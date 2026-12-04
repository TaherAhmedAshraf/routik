import { Request, Response, NextFunction } from 'express';
import { ZodType, ZodError } from 'zod';
import { RouteSchema, NormalizedRouteSchema } from './types';
import { createSchema, maybeParseType, assertZodTree } from './infer';

interface ValidationTarget {
  schema: ZodType<any>;
  source: 'params' | 'query' | 'body';
}

export interface ValidationError extends Error {
  status?: number;
  errors?: Array<{
    path: string;
    message: string;
    code?: string;
  }>;
}

function formatZodError(error: ZodError): ValidationError {
  const err: ValidationError = new Error('Validation failed');
  err.status = 400;
  err.errors = error.issues.map(e => ({
    path: e.path.map(String).join('.'),
    message: e.message,
    code: e.code,
  }));
  return err;
}

function normalizeToZod(value: any, source: string): ZodType<any> | undefined {
  if (value === undefined) return undefined;
  // Anything that cannot be turned into a schema throws here, at registration,
  // rather than leaving the route unvalidated.
  const schema = maybeParseType(value) ?? createSchema(value);
  assertZodTree(schema, source);
  return schema;
}

export function normalizeSchema(schema: RouteSchema): NormalizedRouteSchema {
  for (const [code, response] of Object.entries(schema.meta?.responses ?? {})) {
    if (response.schema) assertZodTree(response.schema, `responses.${code}`);
  }
  return {
    params: normalizeToZod(schema.params, 'params'),
    query: normalizeToZod(schema.query, 'query'),
    body: normalizeToZod(schema.body, 'body'),
    meta: schema.meta,
    before: schema.before,
    after: schema.after,
  };
}

export function createValidatorMiddleware(routeSchema: RouteSchema) {
  const normalized = normalizeSchema(routeSchema);
  const validations: ValidationTarget[] = [];

  if (normalized.params) {
    validations.push({ schema: normalized.params, source: 'params' });
  }
  if (normalized.query) {
    validations.push({ schema: normalized.query, source: 'query' });
  }
  if (normalized.body) {
    validations.push({ schema: normalized.body, source: 'body' });
  }

  return (req: Request, res: Response, next: NextFunction) => {
    for (const validation of validations) {
      const result = validation.schema.safeParse(req[validation.source]);
      if (!result.success) {
        return next(formatZodError(result.error));
      }
      if (validation.source === 'body') {
        (req as any).validatedBody = result.data;
      } else if (validation.source === 'query') {
        (req as any).validatedQuery = result.data;
      } else if (validation.source === 'params') {
        (req as any).validatedParams = result.data;
      }
    }
    // Replaced only once every target has passed. Unknown fields are gone from
    // here on. query and params stay as received (req.query is a getter in Express 5).
    if (normalized.body) {
      req.body = (req as any).validatedBody;
    }
    next();
  };
}