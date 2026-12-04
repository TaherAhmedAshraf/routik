import { zodToJsonSchema } from 'zod-to-json-schema';
import { ZodType } from 'zod';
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

  mergeFrom(otherPaths: JsonSchema, basePath: string = ''): void {
    if (!otherPaths) return;

    const prefix = basePath.replace(/\/$/, '');

    for (const [path, methods] of Object.entries(otherPaths)) {
      if (!path) continue;

      for (const [method, operation] of Object.entries(methods as JsonSchema)) {
        if (method === 'parameters') continue;

        const fullPath = path === '/' ? (prefix || '/') : prefix + path;
        const op = operation as JsonSchema;

        this.routes.push({
          method: method as any,
          path: fullPath,
          schema: {
            meta: {
              summary: op.summary,
              tags: op.tags,
              responses: op.responses,
            },
            body: op.requestBody?.content?.['application/json']?.schema,
            query: op.parameters?.filter((p: any) => p.in === 'query')?.reduce((acc: any, p: any) => {
              acc.properties = acc.properties || {};
              acc.properties[p.name] = p.schema;
              if (p.required) acc.required = acc.required || [];
              if (p.required) acc.required.push(p.name);
              return acc;
            }, { type: 'object' }),
          },
          handlers: [],
        });
      }
    }
  }

  private convertSchema(schema: ZodType<any>): JsonSchema {
    // OpenAPI 3.1 uses JSON Schema. Refs are inlined because a ref relative to
    // this schema's root would not resolve inside the full document.
    const { $schema, ...result } = zodToJsonSchema(schema as any, {
      target: 'jsonSchema7',
      $refStrategy: 'none',
    }) as JsonSchema;
    return result;
  }

  private buildPathParameters(paramsSchema: ZodType<any> | undefined, path: string): JsonSchema[] {
    const paramNamesInPath = (path.match(/:\w+/g) || []).map(p => p.slice(1));
    const schemaObj = paramsSchema ? this.convertSchema(paramsSchema) : {};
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

    const schema = isZodSchema(bodySchema)
      ? this.convertSchema(bodySchema) 
      : bodySchema;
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
                schema: this.convertSchema(response.schema as ZodType<any>),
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

      let querySchema: JsonSchema | undefined;
      if (schema?.query) {
        querySchema = isZodSchema(schema.query)
          ? this.convertSchema(schema.query)
          : (schema.query as unknown as JsonSchema);
      }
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

    if (Object.keys(securitySchemes).length > 0) {
      spec.components = { securitySchemes };
    }

    return spec;
  }
}