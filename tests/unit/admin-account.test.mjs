import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';

const source = await readFile(
  new URL('../../supabase/functions/confirm-admin/index.ts', import.meta.url),
  'utf8',
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
async function execute(responses) {
  const calls = [];
  let handler;
  const sandbox = {
    exports: {},
    Response,
    fetch: async (url, options) => {
      calls.push({
        url,
        method: options.method,
        authorization: options.headers.Authorization,
        body: JSON.parse(options.body),
      });
      const response = responses.shift();
      return new Response(JSON.stringify(response.body), {
        status: response.status ?? 200,
      });
    },
    Deno: {
      env: {
        get: (key) =>
          key === 'SUPABASE_URL' ? 'https://test.supabase.co' : 'test-key',
      },
      serve: (fn) => {
        handler = fn;
      },
    },
  };
  vm.runInNewContext(compiled, sandbox);
  const response = await handler(
    new Request('https://test.example/create', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer test-session',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        id: 'registration',
        roleKey: 'ormawa',
        unitId: '',
        ormawaUnitId: '11111111-1111-4111-8111-111111111111',
      }),
    }),
  );
  return { calls, response };
}
const prepared = {
  body: {
    ok: true,
    id: 'reservation',
    email: 'user@example.com',
    name: 'Pengguna uji',
  },
};
test('a confirmed registration becomes an account with the chosen password hash', async () => {
  const { calls, response } = await execute([
    prepared,
    { body: '$2a$10$hash' },
    { body: { id: 'new-user' } },
    { body: null },
  ]);
  const text = await response.text();
  assert.equal(response.status, 200);
  assert.match(calls[0].url, /confirm_admin_registration$/);
  assert.equal(calls[0].authorization, 'Bearer test-session');
  assert.equal(calls[0].body.p_unit, null);
  assert.match(calls[2].url, /auth\/v1\/admin\/users$/);
  assert.deepEqual(calls[2].body, {
    email: 'user@example.com',
    password_hash: '$2a$10$hash',
    email_confirm: true,
    user_metadata: { display_name: 'Pengguna uji' },
  });
  assert.deepEqual(calls[3].body, {
    p_id: 'registration',
    p_invite: 'reservation',
    p_user: 'new-user',
  });
  assert.ok(!text.includes('$2a$'));
});
test('a caller without Super Admin rights reaches nothing else', async () => {
  const { calls, response } = await execute([{ status: 400, body: {} }]);
  assert.equal(response.status, 403);
  assert.equal(calls.length, 1);
});
test('an address that already has an account is left alone', async () => {
  const { calls, response } = await execute([
    { body: { ok: false, code: 'email_exists' } },
  ]);
  assert.equal(response.status, 400);
  assert.equal(calls.length, 1);
});
test('an account without its role is removed again', async () => {
  const { calls, response } = await execute([
    prepared,
    { body: '$2a$10$hash' },
    { body: { id: 'new-user' } },
    { status: 500, body: {} },
    { body: {} },
  ]);
  assert.equal(response.status, 502);
  assert.equal(calls[4].method, 'DELETE');
  assert.match(calls[4].url, /admin\/users\/new-user$/);
});
