// Run from a project that has the packed routik, express and zod installed.
const assert = require('node:assert');
const { createRequire } = require('node:module');
const load = createRequire(process.cwd() + '/package.json');
const express = load('express');
const { z } = load('zod');
const { createRouter, String, DateTime } = load('routik');

const app = express();
app.set('env', 'test'); // keeps the expected 400 out of the log
app.use(express.json());
const root = createRouter();
const sub = createRouter();
root.useGlobal([(req, res, next) => (req.headers.authorization ? next() : res.status(401).end())]);
sub.post('/:id', { params: { id: String() }, body: { name: z.string(), at: DateTime() } }, (req, res) => {
  res.json({ body: req.body, id: req.params.id });
});
root.use('/items', sub);
app.use(root.getRouter());
root.mountDocs('/docs', app);

const server = app.listen(0, async () => {
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const send = (body, headers = {}) =>
      fetch(`${base}/items/7`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    const auth = { authorization: 'x' };
    assert.strictEqual((await send({})).status, 401);
    assert.strictEqual((await send({}, auth)).status, 400);
    const ok = await send({ name: 'a', at: '2026-01-01', isAdmin: true }, auth);
    assert.deepStrictEqual(await ok.json(), { body: { name: 'a', at: '2026-01-01T00:00:00.000Z' }, id: '7' });
    assert.ok(root.getSpec().paths['/items/{id}'].post);
    assert.strictEqual((await fetch(`${base}/docs/`)).status, 200);
    console.log(`smoke OK on Node ${process.version}`);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
