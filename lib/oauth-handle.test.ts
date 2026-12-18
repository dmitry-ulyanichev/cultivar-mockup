import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveHandleBase, handleCandidate } from './oauth-handle';

test('derives a handle from provider name, falling back to email local part', () => {
  assert.equal(
    deriveHandleBase({ email: 'jane@example.com', displayName: 'Jane Doe' }),
    'jane_doe'
  );
  assert.equal(
    deriveHandleBase({ email: 'jane@example.com', displayName: null }),
    'jane'
  );
  assert.equal(
    deriveHandleBase({ email: 'a@example.com', displayName: null }),
    'a00'
  );
  assert.equal(
    deriveHandleBase({ email: '---@example.com', displayName: null }),
    '000'
  );
});

test('handle stays within 3-24 chars and conflicts get suffixes', () => {
  const long = deriveHandleBase({
    email: 'x@example.com',
    displayName: 'A very long grower nickname that exceeds the limit',
  });
  assert.equal(long.length, 24);
  assert.match(long, /^[a-z0-9_-]{3,24}$/);

  assert.equal(handleCandidate('jane', 0), 'jane');
  assert.equal(handleCandidate('jane', 2), 'jane_2');

  const suffixed = handleCandidate(long, 12);
  assert.ok(suffixed.length <= 24);
  assert.match(suffixed, /_12$/);
});
