---
title: "Express Request Validation and Error Handling"
description: "How routik validates params, query and body, replaces req.body with the parsed value and reports 400 errors to your Express error handler."
---

# Validation

Request data is validated automatically based on your schema definitions.

## How It Works

```typescript
router.post('/users', {
  body: { name: String(1, 100), email: Email() }
}, (req, res) => {
  // req.body holds the parsed body, without unknown fields
  res.json({ id: '1', ...req.validatedBody });
});
```

If validation fails, the handler is NOT called. A 400 error is passed to Express `next()`.

## Two Ways to Define Schemas

### 1. Type Builder API (Recommended)

```typescript
import { createSchema, String, Email, Optional, Number } from 'routik';

router.post('/users', {
  body: createSchema({
    name: String(1, 100),
    email: Email(),
    age: Optional(Number(0, 150))
  })
}, handler);
```

### 2. Raw Zod

```typescript
import { z } from 'zod';

router.post('/users', {
  body: z.object({
    name: z.string().min(1),
    email: z.string().email()
  })
}, handler);
```

## Validation Targets

```typescript
router.get('/users/:id', {
  params: createSchema({ id: String() }),    // req.params
  query: createSchema({                       // req.query
    page: Optional(String()),
    limit: Optional(String())
  }),
  meta: { summary: 'Get user' }
}, handler);
```

All three targets are validated independently. If any fails, the handler is skipped.

## Error Response

Invalid requests return a 400 error:

```json
{
  "error": "Validation failed",
  "errors": [
    { "path": "email", "message": "Invalid email address", "code": "invalid_format" },
    { "path": "name", "message": "Too small: expected string to have >=1 characters", "code": "too_small" }
  ]
}
```

## Error Handler

Add middleware after your routes to handle validation errors:

```typescript
import type { ValidationError } from 'routik';

app.use(router.getRouter());

app.use((err: ValidationError, req, res, next) => {
  if (err.status === 400) {
    return res.status(400).json({
      error: err.message,
      errors: err.errors
    });
  }
  next(err);
});
```

## Custom Error Classes

For business logic errors, use custom error classes:

```typescript
class AppError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
    this.name = 'AppError';
  }
}

class NotFoundError extends AppError {
  constructor(entity: string) {
    super(404, `${entity} not found`);
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(401, message);
  }
}
```

Throw them in handlers:

```typescript
router.get('/users/:id', {
  params: createSchema({ id: String() }),
  meta: { summary: 'Get user' }
}, (req, res) => {
  const user = userStore.find(req.params.id);
  if (!user) throw new NotFoundError('User');
  res.json(user);
});
```

Catch with a global error handler:

```typescript
app.use((err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  if (err.status === 400) {
    return res.status(400).json({ error: err.message, errors: err.errors });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});
```

## Accessing Validated Data

The validated/parsed data is available separately:

```typescript
router.post('/users', {
  body: createSchema({ name: String(), age: Optional(Number()) })
}, (req, res) => {
  req.body             // Same parsed body (unknown fields stripped)
  req.validatedBody    // Parsed body (defaults applied)
  req.validatedQuery   // Parsed query params
  req.validatedParams  // Parsed path params
});
```

Once every target passes, `req.body` is replaced with the parsed body, so unknown fields are stripped and defaults are applied. Use `z.looseObject()` to keep unknown fields. `before` middleware still sees the body as received. `req.query` and `req.params` are left unchanged; use `req.validatedQuery` and `req.validatedParams` for the parsed values. Types are not coerced: query and path values are strings, so use `z.coerce.number()` to accept them as numbers.
