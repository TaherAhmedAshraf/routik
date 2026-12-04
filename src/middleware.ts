import { Request, Response, NextFunction, RequestHandler } from 'express';

/**
 * Runs handlers in order on the same request, so they see the matched route's
 * params. Anything passed to next(), including 'route', leaves the chain at once.
 * Thrown errors and rejected promises are forwarded to next().
 */
export function runChain(handlers: RequestHandler[], req: Request, res: Response, done: NextFunction): void {
  const run = (index: number): void => {
    if (index >= handlers.length) return done();
    const next = (arg?: any): void => (arg ? done(arg) : run(index + 1));
    const fail = (error: unknown): void => done(error || new Error('routik: middleware failed'));
    try {
      const result: any = handlers[index](req, res, next);
      if (typeof result?.then === 'function') result.then(undefined, fail);
    } catch (error) {
      fail(error);
    }
  };
  run(0);
}
