import { z } from 'zod';
import { createRouter, createSchema, OpenApiBuilder, String } from '../src';
import { toOpenApiPaths } from '../src/paths';

const h = () => {};
const spec = (r: ReturnType<typeof createRouter>) => r.getSpec() as any;

describe('toOpenApiPaths', () => {
  it.each([
    ['/', ['/']],
    ['/users/:id', ['/users/{id}']],
    ['/users/:id(\\d+)', ['/users/{id}']],
    ['/users/:id((a|b)\\d)/x', ['/users/{id}/x']],
    ['/users/:id?', ['/users', '/users/{id}']],
    ['/:id?', ['/', '/{id}']],
    ['/f/:name.:ext?', ['/f/{name}', '/f/{name}.{ext}']],
    ['/a/:x?/:y?', ['/a', '/a/{y}', '/a/{x}', '/a/{x}/{y}']],
    ['/f/:name{.:ext}', ['/f/{name}', '/f/{name}.{ext}']],
    ['/files/*rest', ['/files/{rest}']],
    ['/files/:rest+', ['/files/{rest}']],
    ['/dash/:from-:to', ['/dash/{from}-{to}']],
  ])('converts %s', (input, expected) => {
    expect(toOpenApiPaths(input)).toEqual(expected);
  });
});

describe('OpenAPI routes', () => {
  it('lists only the parameters present in each optional variant', () => {
    // Built directly: Express 5 rejects the Express 4 `?` syntax at registration
    const builder = new OpenApiBuilder();
    builder.addRoute({ method: 'get', path: '/u/:id?', schema: { params: createSchema({ id: String() }) }, handlers: [] });
    const { paths } = builder.build();
    expect(paths['/u'].get.parameters).toBeUndefined();
    expect(paths['/u/{id}'].get.parameters).toHaveLength(1);
  });

  it('marks request bodies required unless the schema is optional', () => {
    const router = createRouter();
    router.post('/a', { body: { a: String() } }, h);
    router.post('/b', { body: z.object({}).optional() }, h);
    const { paths } = spec(router);
    expect(paths['/a'].post.requestBody.required).toBe(true);
    expect(paths['/b'].post.requestBody.required).toBe(false);
  });

  it('documents the route Express runs first, across mounts', () => {
    const root = createRouter(), sub = createRouter();
    sub.get('/x', { meta: { summary: 'mounted first' } }, h);
    root.use('/s', sub);
    root.get('/s/x', { meta: { summary: 'own, later' } }, h);
    expect(spec(root).paths['/s/x'].get.summary).toBe('mounted first');
  });

  it('collects security schemes from sub-routers, outer definitions winning', () => {
    const sub = createRouter({ securitySchemes: [
      { id: 'key', type: 'apiKey', in: 'header', name: 'k' },
      { id: 'auth', type: 'http', scheme: 'basic' },
    ] });
    const root = createRouter({ securitySchemes: [{ id: 'auth', type: 'http', scheme: 'bearer' }] });
    root.use('/s', sub);
    const schemes = spec(root).components.securitySchemes;
    expect(schemes.key.name).toBe('k');
    expect(schemes.auth.scheme).toBe('bearer');
  });
});
