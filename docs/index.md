---
title: "routik: Express Validation with Zod and OpenAPI Docs"
description: "routik is a schema-first API router for Express. Define a schema once and get request validation with Zod plus automatic OpenAPI 3.1 and Swagger UI docs."
titleTemplate: false
layout: home

hero:
  name: "routik"
  text: "Validation + Docs for Express"
  tagline: "Define schemas, get validation and OpenAPI docs automatically"
  actions:
    - theme: brand
      text: Get Started
      link: /guide/getting-started
    - theme: alt
      text: View on GitHub
      link: https://github.com/TaherAhmedAshraf/routik

features:
  - title: Simple Schemas
    details: Define validation with type builders like String(), Email(), Optional()
  - title: Auto Validation
    details: Requests are validated automatically before reaching your handler
  - title: Auto Documentation
    details: OpenAPI specs are generated from your routes automatically
  - title: Composable
    details: Split routes into sub-routers and mount them at any path
---

## Validate Express requests and document them from one schema

Install routik with Express and Zod:

```bash
npm install routik express zod
```

Define the schema on the route. The same definition validates the request and describes it in the OpenAPI spec:

```typescript
import express from 'express';
import { createRouter, String, Email } from 'routik';

const app = express();
app.use(express.json());

const router = createRouter({ info: { title: 'My API', version: '1.0.0' } });

router.post('/users', { body: { name: String(), email: Email() } }, (req, res) => {
  res.status(201).json(req.body);
});

app.use(router.getRouter());
router.mountDocs('/docs', app); // Swagger UI
app.listen(3000);
```

Continue with the [Quick Start](/guide/quick-start), read how [validation](/guide/validation) works, or see how the [OpenAPI document](/guide/openapi) is generated.
