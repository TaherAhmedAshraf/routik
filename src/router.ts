import express, { Router, RequestHandler, Request, Response, Application } from 'express';
import swaggerUi from 'swagger-ui-express';
import { OpenApiBuilder } from './openapi';
import { createValidatorMiddleware, normalizeSchema } from './validator';
import { RouterConfig, RouteSchema, RegisteredRoute, HttpMethod, isRouteSchema } from './types';

export class ZodRouter {
  private router: Router;
  private openApiBuilder: OpenApiBuilder;
  private config: RouterConfig;
  private globalMiddlewares: RequestHandler[];

  constructor(config: RouterConfig = {}) {
    // mergeParams lets a mounted sub-router read params from its mount path
    this.router = Router({ mergeParams: true });
    this.config = config;
    this.openApiBuilder = new OpenApiBuilder(config);
    this.globalMiddlewares = [];
  }

  use(path: string, subRouter: ZodRouter): void;
  use(subRouter: ZodRouter): void;
  use(...handlers: RequestHandler[]): void;
  use(path: string, ...handlers: RequestHandler[]): void;
  use(...args: any[]): void {
    const path: string = typeof args[0] === 'string' ? args[0] : '';
    const rest = typeof args[0] === 'string' ? args.slice(1) : args;
    if (rest.length === 1 && rest[0] instanceof ZodRouter) {
      const subRouter: ZodRouter = rest[0];
      this.router.use(path || '/', subRouter.getRouter());
      this.openApiBuilder.mount(path, subRouter.openApiBuilder);
    } else {
      this.router.use(...args);
    }
  }

  useGlobal(handlers: RequestHandler[]): void {
    this.globalMiddlewares.push(...handlers);
  }

  private registerRoute(method: HttpMethod, path: string, schemaOrHandler: RouteSchema | RequestHandler | RequestHandler[], ...handlers: RequestHandler[]): void {
    let schema: RouteSchema | undefined;
    let routeHandlers: RequestHandler[];

    if (Array.isArray(schemaOrHandler)) {
      routeHandlers = [...schemaOrHandler, ...handlers];
    } else if (isRouteSchema(schemaOrHandler)) {
      schema = schemaOrHandler;
      routeHandlers = handlers;
    } else {
      routeHandlers = [schemaOrHandler, ...handlers];
    }

    const validationMiddleware = schema ? createValidatorMiddleware(schema) : null;
    const middlewaresToApply = [...this.globalMiddlewares];

    if (schema?.before) {
      middlewaresToApply.push(...schema.before);
    }

    if (validationMiddleware) {
      middlewaresToApply.push(validationMiddleware);
    }

    if (schema?.after) {
      middlewaresToApply.push(...schema.after);
    }

    middlewaresToApply.push(...routeHandlers);

    (this.router as any)[method](path, ...middlewaresToApply);

    if (schema) {
      const normalizedSchema = normalizeSchema(schema);
      this.openApiBuilder.addRoute({
        method,
        path,
        schema: normalizedSchema,
        handlers: routeHandlers,
      });
    }
  }

  get(path: string, schemaOrHandler: RouteSchema | RequestHandler | RequestHandler[], ...handlers: RequestHandler[]): void {
    this.registerRoute('get', path, schemaOrHandler, ...handlers);
  }

  post(path: string, schemaOrHandler: RouteSchema | RequestHandler | RequestHandler[], ...handlers: RequestHandler[]): void {
    this.registerRoute('post', path, schemaOrHandler, ...handlers);
  }

  put(path: string, schemaOrHandler: RouteSchema | RequestHandler | RequestHandler[], ...handlers: RequestHandler[]): void {
    this.registerRoute('put', path, schemaOrHandler, ...handlers);
  }

  patch(path: string, schemaOrHandler: RouteSchema | RequestHandler | RequestHandler[], ...handlers: RequestHandler[]): void {
    this.registerRoute('patch', path, schemaOrHandler, ...handlers);
  }

  delete(path: string, schemaOrHandler: RouteSchema | RequestHandler | RequestHandler[], ...handlers: RequestHandler[]): void {
    this.registerRoute('delete', path, schemaOrHandler, ...handlers);
  }

  head(path: string, schemaOrHandler: RouteSchema | RequestHandler | RequestHandler[], ...handlers: RequestHandler[]): void {
    this.registerRoute('head', path, schemaOrHandler, ...handlers);
  }

  options(path: string, schemaOrHandler: RouteSchema | RequestHandler | RequestHandler[], ...handlers: RequestHandler[]): void {
    this.registerRoute('options', path, schemaOrHandler, ...handlers);
  }

  getSpec(): object {
    return this.openApiBuilder.build();
  }

  mountDocs(path: string, app: Application): void {
    // serveFiles keeps each mount's spec separate; swaggerUi.serve shares one
    const spec = this.getSpec();
    app.use(path, swaggerUi.serveFiles(spec), swaggerUi.setup(spec));
  }

  getRouter(): Router {
    return this.router;
  }
}

export function createRouter(config?: RouterConfig): ZodRouter {
  return new ZodRouter(config);
}