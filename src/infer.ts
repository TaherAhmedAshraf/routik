import { z, ZodType, ZodObject } from 'zod';

type StringSchema = { type: 'string'; min?: number; max?: number; email?: boolean; url?: boolean; uuid?: boolean; regex?: RegExp; default?: any };
type NumberSchema = { type: 'number'; min?: number; max?: number; int?: boolean; positive?: boolean; negative?: boolean; default?: any };
type BooleanSchema = { type: 'boolean'; default?: any };
type DateSchema = { type: 'date'; min?: Date; max?: Date };
type EnumSchema = { type: 'enum'; values: string[] };
type LiteralSchema = { type: 'literal'; value: string | number | boolean };
type OptionalSchemaBase = { type: 'optional'; default?: any };
type NullableSchemaBase = { type: 'nullable' };
type ArraySchemaBase = { type: 'array' };
type UnionSchemaBase = { type: 'union' };
type ObjectSchemaBase = { type: 'object'; properties: Record<string, SchemaDefinition>; required?: string[] };
type RecordSchemaBase = { type: 'record'; valueType: SchemaDefinition; keyType?: SchemaDefinition };
type JsonSchemaBase = { type: 'json' };
type AnySchemaBase = { type: 'any' };
type NeverSchemaBase = { type: 'never' };
type VoidSchemaBase = { type: 'void' };
type UndefinedSchemaBase = { type: 'undefined' };

export interface OptionalSchema extends OptionalSchemaBase { inner: SchemaDefinition }
export interface NullableSchema extends NullableSchemaBase { inner: SchemaDefinition }
export interface ArraySchema extends ArraySchemaBase { inner: SchemaDefinition }
export interface UnionSchema extends UnionSchemaBase { options: SchemaDefinition[] }
export interface ObjectSchema extends ObjectSchemaBase {}
export interface RecordSchema extends RecordSchemaBase {}
export interface JsonSchema extends JsonSchemaBase {}
export interface AnySchema extends AnySchemaBase {}
export interface NeverSchema extends NeverSchemaBase {}
export interface VoidSchema extends VoidSchemaBase {}
export interface UndefinedSchema extends UndefinedSchemaBase {}

export type SchemaDefinition =
  | StringSchema
  | NumberSchema
  | BooleanSchema
  | DateSchema
  | EnumSchema
  | LiteralSchema
  | OptionalSchema
  | NullableSchema
  | ArraySchema
  | UnionSchema
  | ObjectSchema
  | RecordSchema
  | JsonSchema
  | AnySchema
  | NeverSchema
  | VoidSchema
  | UndefinedSchema
  | { type: 'custom'; schema: ZodType };

function string(min?: number, max?: number): StringSchema {
  return { type: 'string', ...(min !== undefined && { min }), ...(max !== undefined && { max }) };
}

function email(): StringSchema {
  return { type: 'string', email: true };
}

function url(): StringSchema {
  return { type: 'string', url: true };
}

function uuid(): StringSchema {
  return { type: 'string', uuid: true };
}

function regex(pattern: RegExp): StringSchema {
  return { type: 'string', regex: pattern };
}

function number(min?: number, max?: number, int?: boolean): NumberSchema {
  return { type: 'number', ...(min !== undefined && { min }), ...(max !== undefined && { max }), ...(int !== undefined && { int }) };
}

function int(min?: number, max?: number): NumberSchema {
  return { type: 'number', min, max, int: true };
}

function positive(): NumberSchema {
  return { type: 'number', positive: true };
}

function negative(): NumberSchema {
  return { type: 'number', negative: true };
}

function boolean_(): BooleanSchema {
  return { type: 'boolean' };
}

function date(min?: Date, max?: Date): DateSchema {
  return { type: 'date', ...(min !== undefined && { min }), ...(max !== undefined && { max }) };
}

function enum_(values: string[]): EnumSchema {
  return { type: 'enum', values };
}

function literal<T extends string | number | boolean>(value: T): LiteralSchema {
  return { type: 'literal', value };
}

function optional(field: SchemaDefinition, defaultValue?: any): OptionalSchema {
  return { type: 'optional', inner: field, ...(defaultValue !== undefined && { default: defaultValue }) };
}

function nullable(field: SchemaDefinition): NullableSchema {
  return { type: 'nullable', inner: field };
}

function array(field: SchemaDefinition): ArraySchema {
  return { type: 'array', inner: field };
}

function union(options: SchemaDefinition[]): UnionSchema {
  return { type: 'union', options };
}

function object(properties: Record<string, SchemaDefinition>, required?: string[]): ObjectSchema {
  return { type: 'object', properties, ...(required && { required }) };
}

function record(valueType: SchemaDefinition, keyType?: SchemaDefinition): RecordSchema {
  return { type: 'record', valueType, ...(keyType && { keyType }) };
}

function json(): JsonSchema {
  return { type: 'json' };
}

function any(): AnySchema {
  return { type: 'any' };
}

function never(): NeverSchema {
  return { type: 'never' };
}

function void_(): VoidSchema {
  return { type: 'void' };
}

function undefined_(): UndefinedSchema {
  return { type: 'undefined' };
}

function custom<T extends ZodType>(schema: T): { type: 'custom'; schema: T } {
  return { type: 'custom', schema };
}

export const String = string;
export const Email = email;
export const Url = url;
export const Uuid = uuid;
export const Regex = regex;
export const Number = number;
export const Int = int;
export const Positive = positive;
export const Negative = negative;
export const Boolean = boolean_;
export const DateTime = date;
export const Enum = enum_;
export const Literal = literal;
export const Optional = optional;
export const Nullable = nullable;
export const Array = array;
export const Union = union;
export const Obj = object;
export const Record = record;
export const Json = json;
export const Any = any;
export const Never = never;
export const Void = void_;
export const Undefined = undefined_;
export const Custom = custom;

/**
 * Detects Zod 4 schemas by shape, so schemas created by a second installed copy
 * are recognised too. Zod 3 schemas are rejected because they would not be
 * documented or reported correctly.
 */
export function isZodSchema(value: any): value is ZodType<any> {
  if (!value || typeof value !== 'object') return false;
  if (value._zod) return typeof value.safeParse === 'function';
  if (typeof value._def?.typeName === 'string') {
    throw new TypeError('routik: Zod 3 schemas are not supported, use Zod 4');
  }
  return false;
}

/**
 * Zod accepts any value as a child when a schema is built, then fails with an
 * unrelated TypeError on first use. This finds such children, typically a type
 * builder inside z.object(), while the route is being registered.
 */
export function assertZodTree(schema: any, path: string, seen: Set<unknown> = new Set()): void {
  if (!schema?._zod) {
    invalidDefinition(path, 'expected a Zod schema. Type builders such as String() cannot go inside z.object() and other Zod schemas; use a plain object or createSchema()');
  }
  if (seen.has(schema)) return;
  seen.add(schema);

  const def = schema._zod.def;
  const visit = (child: any, childPath: string) => assertZodTree(child, childPath, seen);

  if (def.shape) {
    // Getters declare recursive schemas and may not be resolvable yet, so they are left alone
    for (const [key, property] of Object.entries(Object.getOwnPropertyDescriptors(def.shape))) {
      if ('value' in property) visit(property.value, path ? `${path}.${key}` : key);
    }
  }
  for (const key of ['element', 'innerType', 'keyType', 'valueType', 'left', 'right', 'in', 'out', 'catchall', 'rest']) {
    if (def[key]) visit(def[key], key === 'element' ? `${path}[]` : path);
  }
  for (const key of ['options', 'items']) {
    def[key]?.forEach((child: any) => visit(child, path));
  }
}

function invalidDefinition(path: string, reason: string): never {
  throw new TypeError(`routik: invalid schema definition at "${path || '<root>'}": ${reason}`);
}

function normalizeToSchemaDefinition(value: any, path: string = ''): SchemaDefinition {
  if (isZodSchema(value)) {
    return { type: 'custom', schema: value };
  }

  if (typeof value === 'function') {
    const meta = (value as any)._zodMeta;
    if (isZodSchema(meta)) {
      return { type: 'custom', schema: meta };
    }
    return invalidDefinition(path, 'got a function, did you forget to call the type builder, e.g. String()?');
  }

  if (globalThis.Array.isArray(value)) {
    if (value.length === 0) {
      return { type: 'array', inner: { type: 'any' } };
    }
    if (value.length > 1) {
      return invalidDefinition(path, 'array shorthand takes one item schema, use Union() for several');
    }
    return { type: 'array', inner: normalizeToSchemaDefinition(value[0], `${path}[]`) };
  }

  if (value && typeof value === 'object') {
    if (typeof value.type === 'string') {
      switch (value.type) {
        case 'optional':
        case 'nullable':
        case 'array':
          return { ...value, inner: normalizeToSchemaDefinition(value.inner, path) };
        case 'union':
          if (!globalThis.Array.isArray(value.options) || value.options.length === 0) {
            return invalidDefinition(path, 'union needs at least one option');
          }
          return { ...value, options: value.options.map((o: any) => normalizeToSchemaDefinition(o, path)) };
        case 'record':
          return {
            ...value,
            valueType: normalizeToSchemaDefinition(value.valueType, path),
            ...(value.keyType && { keyType: normalizeToSchemaDefinition(value.keyType, path) }),
          };
        case 'object':
          return { ...value, properties: normalizeProperties(value.properties || {}, path) };
        case 'string':
        case 'number':
        case 'boolean':
        case 'date':
        case 'enum':
        case 'literal':
        case 'json':
        case 'any':
        case 'never':
        case 'void':
        case 'undefined':
        case 'custom':
          return value as SchemaDefinition;
        default:
          return invalidDefinition(path, `unknown type "${value.type}"`);
      }
    }

    if ('_zodMeta' in value) {
      return { type: 'custom', schema: value._zodMeta };
    }

    return { type: 'object', properties: normalizeProperties(value, path) };
  }

  if (value === 'any' || value === 'never' || value === 'void' || value === 'undefined') {
    return { type: value };
  }

  return invalidDefinition(path, `unsupported value ${JSON.stringify(value)}, use a type builder or a Zod schema`);
}

function normalizeProperties(definition: Record<string, any>, path: string): Record<string, SchemaDefinition> {
  const properties: Record<string, SchemaDefinition> = {};
  for (const [key, val] of Object.entries(definition)) {
    properties[key] = normalizeToSchemaDefinition(val, path ? `${path}.${key}` : key);
  }
  return properties;
}

const isoDate = z.union([z.iso.datetime({ offset: true }), z.iso.date()]);

function schemaToZod(field: SchemaDefinition): ZodType<any> {
  switch (field.type) {
    case 'string': {
      let s: any = field.email ? z.email()
        : field.url ? z.url()
        : field.uuid ? z.uuid()
        : z.string();
      if (field.regex && !(field.email || field.url || field.uuid)) s = s.regex(field.regex);
      if (field.min !== undefined) s = s.min(field.min);
      if (field.max !== undefined) s = s.max(field.max);
      if (field.default !== undefined) s = s.default(field.default);
      return s;
    }
    case 'number': {
      let s: ZodType<any> = z.number();
      if (field.int) s = (s as any).int();
      if (field.positive) s = (s as any).positive();
      else if (field.negative) s = (s as any).negative();
      if (field.min !== undefined) s = (s as any).min(field.min);
      if (field.max !== undefined) s = (s as any).max(field.max);
      if (field.default !== undefined) s = s.default(field.default);
      return s;
    }
    case 'boolean': {
      if (field.default !== undefined) {
        return z.boolean().default(field.default);
      }
      return z.boolean();
    }
    case 'date': {
      let s = z.date();
      if (field.min) s = s.min(field.min);
      if (field.max) s = s.max(field.max);
      // JSON, query strings and params carry dates as text
      return z.preprocess(value => (typeof value === 'string' && isoDate.safeParse(value).success ? new Date(value) : value), s);
    }
    case 'enum':
      return z.enum(field.values as [string, ...string[]]);
    case 'literal':
      return z.literal(field.value);
    case 'optional': {
      const inner = schemaToZod(field.inner);
      if (field.default !== undefined) {
        return inner.optional().default(field.default);
      }
      return inner.optional();
    }
    case 'nullable':
      return z.nullable(schemaToZod(field.inner));
    case 'array':
      return z.array(schemaToZod(field.inner));
    case 'union': {
      const options = field.options.map(o => schemaToZod(o));
      if (options.length === 1) {
        return options[0];
      }
      return (z.union as any)(options);
    }
    case 'object': {
      const shape: Record<string, ZodType<any>> = {};
      const requiredFields = field.required || Object.keys(field.properties);
      for (const [key, value] of Object.entries(field.properties)) {
        const schema = schemaToZod(value);
        if (!requiredFields.includes(key)) {
          shape[key] = schema.optional();
        } else {
          shape[key] = schema;
        }
      }
      return z.object(shape);
    }
    case 'record': {
      const valueSchema = schemaToZod(field.valueType);
      if (field.keyType) {
        return z.record(schemaToZod(field.keyType), valueSchema);
      }
      return z.record(z.string(), valueSchema);
    }
    case 'json':
      return z.record(z.string(), z.any());
    case 'any':
      return z.any();
    case 'never':
      return z.never();
    case 'void':
      return z.void();
    case 'undefined':
      return z.undefined();
    case 'custom':
      return field.schema;
  }
}

export function Type<T extends Record<string, any>>(definition: Record<string, any>): {
  _zodMeta: ZodObject<any>;
  _typeInfo?: T;
} {
  return {
    _zodMeta: createSchema(definition),
    _typeInfo: undefined as any,
  };
}

export function createSchema<T extends Record<string, any>>(
  definition: Record<string, any>
): ZodObject<any> {
  return schemaToZod(normalizeToSchemaDefinition(definition)) as ZodObject<any>;
}

export function maybeParseType<T>(value: any): ZodType<any> | undefined {
  if (!value) return undefined;
  if ((typeof value === 'object' || typeof value === 'function') && value._zodMeta) {
    return value._zodMeta as ZodType<any>;
  }
  return isZodSchema(value) ? value : undefined;
}
