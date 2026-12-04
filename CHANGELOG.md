# Changelog

## 1.0.0

First stable release. From this version, breaking changes come with a new major version.

### Upgrading

- From `1.0.0-beta.4` or `beta.5`: no breaking changes.
- From `1.0.0-beta.3`: type builders inside Zod schemas, and response schemas that are not Zod schemas, now throw at startup.
- From `1.0.0-beta.2` or earlier: also follow the migration notes under `1.0.0-beta.3` (Zod 4, parsed `req.body`, inherited `useGlobal()`).

### Fixed

- Documentation examples that used builders without importing them.

### Known limitation

- `z.record(z.string(), Number())` validates string values, because Zod ignores a type builder passed as the value type. Use `z.number()` inside Zod schemas.

## 1.0.0-beta.5

### Fixed

- OpenAPI request bodies are marked `required` unless the schema is optional.
- Optional, patterned and wildcard Express paths (`:id?`, `:id(\\d+)`, `{.:ext}`, `*rest`) become valid OpenAPI paths.
- Security schemes configured on mounted sub-routers appear in the spec.
- When two routes share a method and path, the spec documents the first one, which is the one Express runs.

## 1.0.0-beta.4

### Fixed

- A type builder placed inside a Zod schema, such as `z.object({ at: DateTime() })`, now throws at registration with the property path, instead of failing later with an unrelated `TypeError`.
- Response schemas that are not Zod schemas throw at registration rather than when the spec is built.
- The example app typechecks with Express 4 and 5 types.

## 1.0.0-beta.3

### Breaking changes and migration

- **Zod 4 is required.** `zod` (`^4.6.7`) is now a peer dependency: `npm install zod@^4`. Zod 3 schemas are rejected. Validation error `code` and `message` values are Zod 4's (for example `invalid_string` is now `invalid_format`). `Uuid()` now requires an RFC 4122 UUID. A `Record()` with an enum key requires every key.
- **TypeScript 5.5+** is required for TypeScript users, along with `@types/express`.
- **`req.body` is replaced with the parsed body.** Unknown fields are stripped and defaults applied. Use `z.looseObject()` to keep unknown fields. `before` middleware still sees the original.
- **`useGlobal()` is inherited** by mounted routers, and now applies to all of a router's routes even if called after they were registered. Check routes you expect to be public. It rejects error handlers.
- **Invalid schema definitions throw at startup** (string shorthands such as `'string'`, uncalled builders, unknown types, array shorthand with several items). Before, they could leave input unvalidated.
- **Nested `Nullable()` fields are required**, as top-level ones already were. Wrap in `Optional()` to allow omission.
- `OpenApiBuilder.mergeFrom()` was removed; use `router.use(path, subRouter)`.

### Fixed

- `default` on string and number definitions no longer drops other constraints.
- Plain objects nested in `Obj()`, and the required list of a top-level `Obj()`, work.
- `DateTime()` accepts the ISO 8601 strings that JSON requests send.
- OpenAPI: query `required` flags were inverted; sub-routers lost path parameters, security and response schemas; schemas were not valid 3.1; `$ref`s could be broken; `openIdConnect` schemes were empty.
- Sub-routers can read parameters from their mount path.
- Several `mountDocs()` calls no longer show the same spec.
- Types: `req.validatedBody` / `validatedQuery` / `validatedParams`, handler arrays, plain-object schemas.

### Added

- `use(subRouter)` without a path.
- `meta.description`.
