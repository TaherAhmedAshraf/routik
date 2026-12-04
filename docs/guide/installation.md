---
title: "Installation"
description: "Install routik with Express and Zod. Requirements: Node.js 18+, Express 4 or 5, Zod 4, and TypeScript 5.5+ for TypeScript projects."
---

# Installation

## Requirements

- Node.js 18+
- Express 4 or 5
- Zod 4.6.7+

## Install

```bash
npm install routik express zod
```

Express and Zod are peer dependencies, so your app and routik share one copy of each.

## TypeScript

Use TypeScript 5.5 or newer and install the Express types:

```bash
npm install -D typescript @types/express
```

## Next

[Create your first route](./first-route)