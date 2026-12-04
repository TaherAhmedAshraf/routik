import { z } from 'zod';
import { createRouter, DateTime, Optional, String } from '../src';

const spec = (router: ReturnType<typeof createRouter>) => router.getSpec() as any;

function refs(node: any, found: string[] = []): string[] {
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$ref') found.push(value as string);
      else refs(value, found);
    }
  }
  return found;
}

const resolves = (doc: any) =>
  refs(doc).every(ref => ref.startsWith('#/components/schemas/') && doc.components.schemas[ref.split('/').pop()!]);

describe('OpenAPI with Zod 4', () => {
  it('documents dates as date-time strings', () => {
    const router = createRouter();
    router.post('/x', { body: { at: DateTime(), maybe: Optional(DateTime()) }, meta: { responses: { '200': { description: 'ok', schema: z.object({ at: z.date() }) } } } }, () => {});
    const op = spec(router).paths['/x'].post;
    const body = op.requestBody.content['application/json'].schema;
    expect(body.properties.at).toEqual({ type: 'string', format: 'date-time' });
    expect(body.required).toEqual(['at']);
    expect(op.responses['200'].content['application/json'].schema.properties.at.format).toBe('date-time');
  });

  it('describes requests by input and responses by output', () => {
    const schema = z.object({ n: z.number().default(1) });
    const router = createRouter();
    router.post('/x', { body: schema, meta: { responses: { '200': { description: 'ok', schema } } } }, () => {});
    const op = spec(router).paths['/x'].post;
    expect(op.requestBody.content['application/json'].schema.required).toBeUndefined();
    expect(op.responses['200'].content['application/json'].schema.required).toEqual(['n']);
  });

  it('moves recursive and named schemas into components', () => {
    const Node: z.ZodType = z.object({ name: z.string(), get children() { return z.array(Node); } });
    const Other: z.ZodType = z.object({ id: z.number(), get next() { return Other.optional(); } });
    const Tag = z.object({ label: z.string() }).meta({ id: 'Tag' });
    const router = createRouter();
    router.post('/a', { body: Node }, () => {});
    router.post('/b', { body: Other }, () => {});
    router.post('/c', { body: z.object({ tag: Tag }), query: z.object({ q: z.string(), tag: Tag.optional() }) }, () => {});
    router.post('/d', { body: z.object({ node: Node, tag: Tag }) }, () => {});
    const doc = spec(router);
    expect(refs(doc).length).toBeGreaterThan(3);
    expect(resolves(doc)).toBe(true);
    expect(doc.components.schemas.Tag.properties.label).toEqual({ type: 'string' });
    const ref = (path: string) => doc.paths[path].post.requestBody.content['application/json'].schema.$ref;
    expect(ref('/a')).not.toBe(ref('/b'));
    expect(doc.paths['/c'].post.parameters.map((p: any) => p.name)).toEqual(['q', 'tag']);
    expect(spec(router)).toEqual(doc);
  });

  it('reads parameters from a recursive root schema', () => {
    const Query: z.ZodType = z.object({ q: z.string(), get nested() { return Query.optional(); } });
    const router = createRouter();
    router.get('/x', { query: Query }, () => {});
    const doc = spec(router);
    expect(doc.paths['/x'].get.parameters.map((p: any) => p.name)).toEqual(['q', 'nested']);
    expect(resolves(doc)).toBe(true);
  });

  it('does not crash on types JSON Schema cannot express', () => {
    const router = createRouter();
    router.post('/x', { body: z.object({ big: z.bigint(), fn: z.custom(), s: z.symbol() }) }, () => {});
    expect(() => router.getSpec()).not.toThrow();
  });

  it('includes the route description', () => {
    const router = createRouter();
    router.get('/x', { meta: { description: 'Long text' } }, () => {});
    expect(spec(router).paths['/x'].get.description).toBe('Long text');
  });

  it('rejects a response schema that is not Zod', () => {
    const router = createRouter();
    const meta = { responses: { '200': { description: 'ok', schema: { a: String() } as any } } };
    expect(() => router.get('/x', { meta }, () => {})).toThrow(/routik.*responses\.200/);
  });
});
