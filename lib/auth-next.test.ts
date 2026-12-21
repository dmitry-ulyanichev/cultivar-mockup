import test from 'node:test';
import assert from 'node:assert/strict';
import { authPath, safeNextPath } from './auth-next';

test('keeps safe same-origin paths, including query and hash', () => {
  assert.equal(
    safeNextPath('/strain/barneys-farm/gelato-41#write-review'),
    '/strain/barneys-farm/gelato-41#write-review'
  );
  assert.equal(
    safeNextPath('/account?tab=reviews'),
    '/account?tab=reviews'
  );
});

test('rejects external, protocol-relative, and malformed destinations', () => {
  assert.equal(safeNextPath('https://evil.example/'), null);
  assert.equal(safeNextPath('//evil.example/'), null);
  assert.equal(safeNextPath('/\\evil.example/'), null);
  assert.equal(safeNextPath('javascript:alert(1)'), null);
  assert.equal(safeNextPath('/ok\nSet-Cookie: x=1'), null);
  assert.equal(safeNextPath(''), null);
  assert.equal(safeNextPath(null), null);
});

test('rejects auth routes so failures cannot loop', () => {
  assert.equal(safeNextPath('/auth/login'), null);
  assert.equal(safeNextPath('/auth/register?next=/account'), null);
});

test('authPath carries a valid next destination', () => {
  assert.equal(
    authPath('register', '/strain/a/b#write-review'),
    '/auth/register?next=%2Fstrain%2Fa%2Fb%23write-review'
  );
  assert.equal(authPath('login', 'https://evil.example/'), '/auth/login');
});
