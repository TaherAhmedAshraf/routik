import { z, ZodType } from 'zod';
import { isZodSchema } from './infer';
import {
  RouterConfig,
  RegisteredRoute,
  RouteMeta,
  SecurityScheme,
} from './types';

interface JsonSchema {
  [key: string]: any;
}

export class OpenApiBuilder {
  private config: RouterConfig;
  private routes: RegisteredRoute[] = [];
  private mounts: Array<{ prefix: string; builder: OpenApiBuilder }> = [];
  /** Named and recursive schemas, collected while building a document. */
  private components: JsonSchema = {};

  constructor(config: RouterConfig = {}) {
    this.config = config;
  }

  addRoute(route: RegisteredRoute): void {
    this.routes.push(route);
  }

  /** Routes of this builder and of everything mounted on it, with prefixes applied. */
  getRoutes(): RegisteredRoute[] {
    const mounted = this.mounts.flatMap(({ prefix, builder }) =>
      builder.getRoutes().map(route => ({
        ...route,
        path: route.path === '/' ? prefix || '/' : prefix + route.path,
      }))
    );
    return [...this.routes, ...mounted];
  }

  /** Includes another builder's routes. Routes it gains later are included too. */
  mount(prefix: string, builder: OpenApiBuilder): void {
    this.mounts.push({ prefix: prefix.replace(/\/$/, ''), builder });
  }

  private convertSchema(schema: ZodType<any>, io: 'input' | 'output'): JsonSchema {
    if (!isZodSchema(schema)) {
      throw new TypeError('routik: response schemas must be Zod schemas, wrap definitions in createSchema()');
    }
    const { $schema, $defs, ...root } = z.toJSONSchema(schema, {
      target: 'draft-2020-12',
      io,
      unrepresentable: 'any',
      override: ({ zodSchema, jsonSchema }) => {
        if (zodSchema._zod.def.type === 'date') {
          Object.assign(jsonSchema, { type: 'string', format: 'date-time' });
        }
      },
    }) as JsonSchema;
    return this.hoistDefinitions(root, $defs || {});
  }

  /**
   * Refs produced by Zod are relative to the converted schema and would not
   * resolve inside the full document, so their targets move to components.
   */
  private hoistDefinitions(root: JsonSchema, defs: JsonSchema): JsonSchema {
    const selfReferencing = JSON.stringify([root, defs]).includes('"$ref":"#"');
    const targets: Array<[ref: string, name: string, schema: JsonSchema]> = Object.entries(defs).map(
      ([key, schema]) => [`#/$defs/${key}`, key.replace(/^__/, '').replace(/[^\w.-]/g, '_'), schema as JsonSchema]
    );
    if (selfReferencing) targets.push(['#', 'recursive', root]);
    if (targets.length === 0) return root;

    // Reuse a name when the content is identical, otherwise try the next suffix
    for (let attempt = 1; ; attempt++) {
      const suffix = attempt === 1 ? '' : `_${attempt}`;
      const refs = new Map(targets.map(([ref, name]) => [ref, `#/components/schemas/${name}${suffix}`]));
      const rewrite = (node: any): any => {
        if (globalThis.Array.isArray(node)) return node.map(rewrite);
        if (!node || typeof node !== 'object') return node;
        return Object.fromEntries(Object.entries(node).map(([key, value]) =>
          [key, key === '$ref' && refs.has(value as string) ? refs.get(value as string) : rewrite(value)]
        ));
      };
      const entries = targets.map(([, name, schema]) => [name + suffix, rewrite(schema)] as const);
      const clash = entries.some(([name, schema]) =>
        name in this.components && JSON.stringify(this.components[name]) !== JSON.stringify(schema)
      );
      if (clash) continue;
      for (const [name, schema] of entries) this.components[name] = schema;
      return selfReferencing ? { $ref: refs.get('#') } : rewrite(root);
    }
  }

  /** Follows a ref into components, for places that need an object's properties. */
  private resolve(schema: JsonSchema): JsonSchema {
    const name = schema.$ref?.replace('#/components/schemas/', '');
    return name ? this.components[name] ?? schema : schema;
  }

  private buildPathParameters(paramsSchema: ZodType<any> | undefined, path: string): JsonSchema[] {
    const paramNamesInPath = (path.match(/:\w+/g) || []).map(p => p.slice(1));
    const schemaObj = paramsSchema ? this.resolve(this.convertSchema(paramsSchema, 'input')) : {};
    const params = schemaObj.properties || {};

    return paramNamesInPath.map(name => ({
      name,
      in: 'path' as const,
      required: true,
      schema: params[name] || { type: 'string' },
    }));
  }

  private buildRequestBody(bodySchema: ZodType<any> | undefined): JsonSchema | undefined {
    if (!bodySchema) return undefined;

    const schema = this.convertSchema(bodySchema, 'input');
    return {
      content: {
        'application/json': {
          schema,
        },
      },
    };
  }

  private buildResponses(responses: RouteMeta['responses']): JsonSchema {
    const result: JsonSchema = {};
    if (!responses) return result;

    for (const [code, response] of Object.entries(responses)) {
      result[code] = {
        description: response.description,
        content: response.schema
          ? {
              'application/json': {
                schema: this.convertSchema(response.schema, 'output'),
              },
            }
          : undefined,
      };
    }
    return result;
  }

  private buildSecurity(scheme: SecurityScheme): JsonSchema {
    switch (scheme.type) {
      case 'http':
        return { type: 'http', scheme: scheme.scheme };
      case 'apiKey':
        return { type: 'apiKey', in: scheme.in, name: scheme.name };
      case 'oauth2':
        return { type: 'oauth2', flows: scheme.flows };
      case 'openIdConnect':
        return { type: 'openIdConnect', openIdConnectUrl: scheme.openIdConnectUrl };
      default:
        return {};
    }
  }

  private expressPathToOpenApi(path: string): string {
    return path.replace(/:(\w+)/g, '{$1}');
  }

  build(): JsonSchema {
    const info = {
      title: this.config.info?.title || 'API',
      version: this.config.info?.version || '1.0.0',
      description: this.config.info?.description,
    };

    const paths: JsonSchema = {};
    this.components = {};

    for (const route of this.getRoutes()) {
      const { method, path, schema } = route;
      const routeMeta = schema?.meta || {};
      const openApiPath = this.expressPathToOpenApi(path);

      if (!paths[openApiPath]) {
        paths[openApiPath] = {};
      }

      const responses = this.buildResponses(routeMeta.responses);
      if (Object.keys(responses).length === 0) {
        responses['200'] = { description: 'OK' };
      }
      const operation: JsonSchema = { responses };

      if (routeMeta.summary) {
        operation.summary = routeMeta.summary;
      }
      if (routeMeta.description) {
        operation.description = routeMeta.description;
      }
      if (routeMeta.tags) {
        operation.tags = routeMeta.tags;
      }
      if (routeMeta.security) {
        operation.security = routeMeta.security;
      }

      const pathParams = this.buildPathParameters(schema?.params, path);
      if (pathParams.length > 0) {
        operation.parameters = pathParams;
      }

      const requestBody = this.buildRequestBody(schema?.body);
      if (requestBody) {
        operation.requestBody = requestBody;
      }

      const querySchema = schema?.query
        ? this.resolve(this.convertSchema(schema.query, 'input'))
        : undefined;
      if (querySchema?.properties) {
        const queryParams = Object.entries(querySchema.properties).map(([name, s]) => ({
          name,
          in: 'query' as const,
          required: querySchema!.required?.includes(name) ?? false,
          schema: s,
        }));
        operation.parameters = [...(operation.parameters || []), ...queryParams];
      }

      paths[openApiPath][method] = operation;
    }

    const securitySchemes: JsonSchema = {};
    if (this.config.securitySchemes) {
      for (const scheme of this.config.securitySchemes) {
        securitySchemes[scheme.id] = this.buildSecurity(scheme);
      }
    }

    const spec: JsonSchema = {
      openapi: '3.1.0',
      info,
      paths,
    };

    spec.servers = this.config.servers?.length
      ? this.config.servers
      : [{ url: '/' }];

    const components: JsonSchema = {};
    if (Object.keys(this.components).length > 0) components.schemas = this.components;
    if (Object.keys(securitySchemes).length > 0) components.securitySchemes = securitySchemes;
    if (Object.keys(components).length > 0) spec.components = components;

    return spec;
  }
}