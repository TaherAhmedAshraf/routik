import { Router, RequestHandler, ErrorRequestHandler, Request, Application } from 'express';
import swaggerUi from 'swagger-ui-express';
import { OpenApiBuilder } from './openapi';
import { createValidatorMiddleware, normalizeSchema } from './validator';
import { runChain } from './middleware';
import { RouterConfig, RouteSchema, RegisteredRoute, HttpMethod, isRouteSchema } from './types';

/** Per-request list of the routers that the request is currently mounted under. */
const ANCESTORS = Symbol('routik.ancestors');
type MountedRequest = Request & { [ANCESTORS]?: ZodRouter[] };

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
      const enter: RequestHandler = (req: MountedRequest, _res, next) => {
        (req[ANCESTORS] ??= []).push(this);
        next();
      };
      const leave: RequestHandler = (req: MountedRequest, _res, next) => {
        req[ANCESTORS]!.pop();
        next();
      };
      const leaveOnError: ErrorRequestHandler = (error, req: MountedRequest, _res, next) => {
        req[ANCESTORS]!.pop();
        next(error);
      };
      this.router.use(path || '/', enter, subRouter.getRouter(), leave, leaveOnError);
      this.openApiBuilder.mount(path, subRouter.openApiBuilder);
    } else {
      this.router.use(...args);
    }
  }

  /**
   * Middleware for every route of this router and of routers mounted on it with
   * use(), whether they are registered before or after this call. It does not
   * cover handlers added through use() or directly on getRouter().
   */
  useGlobal(handlers: RequestHandler[]): void {
    if (handlers.some(h => typeof h !== 'function' || h.length > 3)) {
      throw new TypeError('routik: useGlobal() takes request handlers, register error handlers with use()');
    }
    this.globalMiddlewares.push(...handlers);
  }

  private runGlobals: RequestHandler = (req: MountedRequest, res, next) => {
    // Resolved per request: outermost router first, this router last
    const routers = [...(req[ANCESTORS] ?? []), this];
    runChain(routers.flatMap(r => r.globalMiddlewares), req, res, next);
  };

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
    const middlewaresToApply: RequestHandler[] = [this.runGlobals];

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