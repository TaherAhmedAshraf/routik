---
title: "Schema Types for Express Request Validation"
description: "Define request schemas in routik with type builders such as String() and Number(), or with plain Zod schemas."
---

# Schema Types

Define what data your API accepts.

## Two Ways

```typescript
// 1. Type builders - String(), Number(), etc.
body: { name: String(), age: Number() }

// 2. Raw Zod
body: z.object({ name: z.string() })
```

## Type Builders (Recommended)

Import and use:

```typescript
import { String, Number, Boolean, Email, Url, Uuid } from 'routik';

body: {
  name: String(),        // string
  age: Number(),         // number
  active: Boolean(),     // boolean
  email: Email(),        // valid email
  url: Url(),           // valid URL
  id: Uuid()            // valid UUID
}
```

Don't put type builders inside Zod schemas: `z.object({ name: String() })` throws when the route is registered. Use a plain object, `createSchema()`, or Zod types throughout. Take particular care with `z.record()`: Zod silently ignores a builder passed as its value type, so `z.record(z.string(), Number())` validates string values.

## Next: [Basic Types](./schema-basic)