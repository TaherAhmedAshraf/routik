import express from 'express';
import request from 'supertest';
import { createRouter, String, Number } from '../src';

function setup() {
  const app = express();
  app.use(express.json());
  const router = createRouter();
  const seen: any = {};
  router.post('/x', {
    query: { q: String() },
    body: { name: String(), age: { type: 'number', default: 5 } },
    before: [(req, _res, next) => { seen.before = req.body; next(); }],
    after: [(req, _res, next) => { seen.after = req.body; next(); }],
  }, (req, res) => { res.json(req.body); });
  router.post('/fail', {
    body: { name: String() },
    query: { n: Number() },
  }, () => {});
  app.use(router.getRouter());
  app.use((err: any, req: any, res: any, _next: any) => res.status(err.status || 500).json({ body: req.body }));
  return { app, seen };
}

describe('req.body after validation', () => {
  it('holds the parsed body for after hooks and handlers', async () => {
    const { app, seen } = setup();
    const res = await request(app).post('/x?q=1').send({ name: 'a', isAdmin: true });
    expect(res.body).toEqual({ name: 'a', age: 5 });
    expect(seen.before).toEqual({ name: 'a', isAdmin: true });
    expect(seen.after).toEqual({ name: 'a', age: 5 });
  });

  it('is left untouched when any target fails', async () => {
    const { app } = setup();
    const res = await request(app).post('/fail').send({ name: 'a', extra: 1 });
    expect(res.status).toBe(400);
    expect(res.body.body).toEqual({ name: 'a', extra: 1 });
  });
});
