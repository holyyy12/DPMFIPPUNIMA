import assert from 'node:assert/strict';
import test from 'node:test';
import { excerpt } from '../../lib/excerpt.ts';

test('a shared link gets the opening words, cut between words', () => {
  assert.equal(excerpt('Rapat  kerja\nselesai.'), 'Rapat kerja selesai.');
  assert.equal(excerpt(null), '');
  const long = excerpt('kata panjang, '.repeat(40));
  assert.ok(long.length <= 161);
  assert.match(long, /(kata|panjang)…$/);
});
