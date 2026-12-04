import { z } from 'zod';
import { createRouter, createSchema, String, DateTime } from '../src';

const register = (body: any) => () => createRouter().post('/x', { body }, () => {});

describe('type builders inside Zod schemas', () => {
  it.each([
    ['an object', () => z.object({ at: DateTime() as any }), /"body\.at"/],
    ['a nested array', () => z.object({ tags: z.array(String() as any) }), /"body\.tags\[\]"/],
    ['an optional', () => z.object({ a: z.optional(String() as any) }), /"body\.a"/],
    ['a union', () => z.union([z.string(), String() as any]), /"body"/],
    // As the second argument, Zod itself discards a non-schema, so only the key can be checked
    ['a record key', () => z.record(String() as any, z.string()), /"body"/],
    ['a plain definition', () => ({ a: z.array(String() as any) }), /"body\.a\[\]"/],
  ])('throws at registration for %s', (_label, schema, path) => {
    expect(register(schema())).toThrow(/Type builders/);
    expect(register(schema())).toThrow(path);
  });

  it('accepts valid composed, recursive and builder-made schemas', () => {
    const Node: z.ZodType = z.object({ get children() { return z.array(Node); } });
    const Lazy: z.ZodType = z.lazy(() => z.object({ next: Lazy.optional() }));
    const valid = z.object({
      node: Node,
      lazy: Lazy,
      made: createSchema({ a: String() }),
      tuple: z.tuple([z.string()], z.number()),
      both: z.intersection(z.object({}), z.looseObject({})),
      mapped: z.string().transform(Number),
      extended: z.object({ a: z.string() }).extend({ b: z.number() }),
    });
    expect(register(valid)).not.toThrow();
    expect(register({ nested: { at: DateTime() } })).not.toThrow();
  });
});
