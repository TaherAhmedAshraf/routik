import express, { RequestHandler } from 'express';
import request from 'supertest';
import { createRouter, ZodRouter } from '../src';

const mark = (label: string): RequestHandler => (req: any, _res, next) => { (req.trail ??= []).push(label); next(); };
const reply: RequestHandler = (req: any, res) => { res.json({ trail: req.trail ?? [], params: req.params }); };

function serve(router: ZodRouter) {
  const app = express();
  app.use(router.getRouter());
  app.use((req: any, res: any) => res.status(404).json({ trail: req.trail ?? [] }));
  app.use((err: any, req: any, res: any, _next: any) => res.status(err.status || 500).json({ message: err.message, trail: req.trail ?? [] }));
  return request(app);
}

describe('useGlobal inheritance', () => {
  it('runs ancestors outermost first, whatever the call order', async () => {
    const root = createRouter(), mid = createRouter(), leaf = createRouter();
    root.use('/mid', mid);
    mid.use('/leaf/:id', leaf);
    leaf.get('/', reply);
    leaf.useGlobal([mark('leaf')]);
    mid.useGlobal([mark('mid')]);
    root.useGlobal([mark('root')]);
    const res = await serve(root).get('/mid/leaf/7');
    expect(res.body).toEqual({ trail: ['root', 'mid', 'leaf'], params: { id: '7' } });
  });

  it('does not leak to siblings or unmatched paths', async () => {
    const root = createRouter(), guarded = createRouter(), open = createRouter();
    guarded.useGlobal([mark('guarded')]);
    guarded.get('/a', reply);
    open.get('/b', reply);
    root.use(guarded);
    root.use(open);
    root.get('/c', reply);
    const client = serve(root);
    expect((await client.get('/a')).body.trail).toEqual(['guarded']);
    expect((await client.get('/b')).body.trail).toEqual([]);
    expect((await client.get('/c')).body.trail).toEqual([]);
    expect((await client.get('/missing')).body.trail).toEqual([]);
  });

  it('applies the right parent to a router mounted twice', async () => {
    const shared = createRouter();
    shared.get('/x', reply);
    const root = createRouter(), a = createRouter(), b = createRouter();
    a.useGlobal([mark('a')]);
    b.useGlobal([mark('b')]);
    a.use(shared);
    b.use(shared);
    root.use('/a', a);
    root.use('/b', b);
    const client = serve(root);
    expect((await client.get('/a/x')).body.trail).toEqual(['a']);
    expect((await client.get('/b/x')).body.trail).toEqual(['b']);
  });

  it('forgets a parent once the request leaves it, also after an error', async () => {
    const root = createRouter(), guarded = createRouter(), child = createRouter(), later = createRouter();
    child.get('/skip', (_req, _res, next) => next());
    child.get('/boom', () => { throw new Error('boom'); });
    guarded.useGlobal([mark('guarded')]);
    guarded.use(child);
    later.get('/skip', reply);
    later.get('/boom', reply);
    root.use(guarded);
    root.getRouter().use(((_err, _req, _res, next) => next()) as express.ErrorRequestHandler);
    root.use(later);
    const client = serve(root);
    expect((await client.get('/skip')).body.trail).toEqual(['guarded']);
    expect((await client.get('/boom')).body.trail).toEqual(['guarded']);
  });

  it.each([
    ['next(err)', ((_req, _res, next) => next(Object.assign(new Error('denied'), { status: 401 }))) as RequestHandler],
    ['a thrown error', (() => { throw Object.assign(new Error('denied'), { status: 401 }); }) as RequestHandler],
    ['a rejected promise', (async () => { throw Object.assign(new Error('denied'), { status: 401 }); }) as RequestHandler],
  ])('blocks the handler on %s', async (_label, guard) => {
    const root = createRouter(), child = createRouter();
    child.get('/x', reply);
    root.useGlobal([guard]);
    root.use(child);
    const res = await serve(root).get('/x');
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('denied');
  });

  it("supports next('route')", async () => {
    const root = createRouter(), child = createRouter();
    child.useGlobal([(_req, _res, next) => next('route')]);
    child.get('/x', reply);
    root.use(child);
    root.get('/x', (_req, res) => { res.json({ fallback: true }); });
    expect((await serve(root).get('/x')).body).toEqual({ fallback: true });
  });

  it('rejects error handlers and non-functions', () => {
    expect(() => createRouter().useGlobal([((_e: any, _q: any, _s: any, _n: any) => {}) as any])).toThrow(/routik/);
    expect(() => createRouter().useGlobal([undefined as any])).toThrow(/routik/);
  });
});
