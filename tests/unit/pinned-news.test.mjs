import assert from 'node:assert/strict';
import test from 'node:test';
import { isPinned, newsOf, pinnedFirst } from '../../lib/public-portal.ts';

const item = (id, content_type, featured) => ({ id, content_type, featured });
const ids = (items) => items.map((x) => x.id).join('');

test('the pinned news item leads and the rest keep their order', () => {
  const contents = [
    item('a', 'berita'),
    item('b', 'd-sight', true),
    item('c', 'berita', false),
    item('d', 'berita', true),
    item('e', 'berita'),
  ];
  assert.equal(ids(newsOf(contents)), 'dace');
  assert.equal(ids(pinnedFirst(contents)), 'dabce');
  assert.equal(ids(contents), 'abcde');
});

test('without a pin the newest news item stays in front', () => {
  assert.equal(ids(newsOf([item('a', 'berita'), item('b', 'berita')])), 'ab');
  assert.equal(isPinned(item('x', 'd-sight', true)), false);
});
