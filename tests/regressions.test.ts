import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { createRouter, createSchema, String, Number, Optional, Nullable, Obj } from '../src';

const parse = (def: any, value: unknown) => createSchema(def).safeParse(value).success;

describe('schema definitions fail closed', () => {
  it.each([
    ['a string shorthand', { name: 'string' }],
    ['an uncalled builder', { name: String }],
    ['an unknown type', { name: { type: 'strin' } }],
    ['a missing value', { name: undefined }],
    ['a multi-item array', { name: [String(), Number()] }],
  ])('rejects %s at registration', (_label, body) => {
    expect(() => createRouter().post('/x', { body: body as any }, () => {})).toThrow(/routik/);
  });

  it('rejects Zod 3 style schemas', () => {
    expect(() => createSchema({ a: { _def: { typeName: 'ZodString' } } })).toThrow(/Zod 3/);
  });
});

describe('type builders', () => {
  it('keeps constraints when a default is set', () => {
    expect(parse({ n: { type: 'number', min: 10, default: 20 } }, { n: 1 })).toBe(false);
    expect(parse({ s: { type: 'string', email: true, default: 'a@b.co' } }, { s: 'x' })).toBe(false);
  });

  it('normalizes plain objects nested in Obj()', () => {
    expect(parse(Obj({ a: { b: String() } }), { a: { b: 'x' } })).toBe(true);
    expect(parse(Obj({ a: { b: String() } }), {})).toBe(false);
  });

  it('honours the required list of a top level Obj()', () => {
    expect(parse(Obj({ a: String(), b: String() }, ['a']), { a: 'x' })).toBe(true);
  });

  it('treats Nullable the same at every depth', () => {
    expect(parse({ n: Nullable(String()) }, {})).toBe(false);
    expect(parse({ u: { n: Nullable(String()) } }, { u: {} })).toBe(false);
    expect(parse({ u: { n: Nullable(String()) } }, { u: { n: null } })).toBe(true);
  });
});

describe('OpenAPI output', () => {
  it('marks required query parameters correctly', () => {
    const router = createRouter();
    router.get('/x', { query: { a: String(), b: Optional(String()) } }, () => {});
    const params = (router.getSpec() as any).paths['/x'].get.parameters;
    expect(params.map((p: any) => [p.name, p.required])).toEqual([['a', true], ['b', false]]);
  });

  it('keeps sub-router details, including routes added after mounting', () => {
    const root = createRouter();
    const sub = createRouter();
    root.use('/orgs/:org', sub);
    sub.get('/:id', {
      params: { id: String() },
      meta: { security: [{ bearer: [] }], responses: { '200': { description: 'ok', schema: z.object({ a: z.string() }) } } },
    }, () => {});
    const op = (root.getSpec() as any).paths['/orgs/{org}/{id}'].get;
    expect(op.parameters.map((p: any) => p.name)).toEqual(['org', 'id']);
    expect(op.security).toEqual([{ bearer: [] }]);
    expect(op.responses['200'].content['application/json'].schema.properties.a).toEqual({ type: 'string' });
  });

  it('emits OpenAPI 3.1 compatible schemas without relative refs', () => {
    const shared = z.string().nullable();
    const router = createRouter();
    router.post('/x', { body: z.object({ a: shared, b: shared, n: z.number().positive() }) }, () => {});
    const json = JSON.stringify(router.getSpec());
    expect(json).not.toContain('$ref');
    expect(json).not.toContain('"nullable"');
    expect(json).toContain('"exclusiveMinimum":0');
  });

  it('documents openIdConnect schemes', () => {
    const router = createRouter({ securitySchemes: [{ id: 'o', type: 'openIdConnect', openIdConnectUrl: 'https://example.com/c' }] });
    expect((router.getSpec() as any).components.securitySchemes.o.openIdConnectUrl).toBe('https://example.com/c');
  });
});

describe('runtime', () => {
  it('passes mount path params to sub-routers', async () => {
    const app = express();
    const root = createRouter();
    const sub = createRouter();
    sub.get('/', (req, res) => { res.json(req.params); });
    root.use('/orgs/:org', sub);
    app.use(root.getRouter());
    expect((await request(app).get('/orgs/acme')).body).toEqual({ org: 'acme' });
  });

  it('serves a separate spec for each docs mount', async () => {
    const app = express();
    createRouter({ info: { title: 'First' } }).mountDocs('/a', app);
    createRouter({ info: { title: 'Second' } }).mountDocs('/b', app);
    expect((await request(app).get('/a/swagger-ui-init.js')).text).toContain('First');
    expect((await request(app).get('/b/swagger-ui-init.js')).text).toContain('Second');
  });
});
