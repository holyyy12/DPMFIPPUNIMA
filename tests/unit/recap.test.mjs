import assert from 'node:assert/strict';
import test from 'node:test';
import { durationText, inRange, recap } from '../../lib/domain/recap.mjs';

const item = (over) => ({
  submitted_at: '2026-10-01T00:00:00Z',
  status: 'received',
  first_response_at: null,
  finished_at: null,
  rating: null,
  waiting: null,
  new_reply: false,
  category: 'Fasilitas',
  ...over,
});
const options = { targetDays: 2, status: (x) => x, handler: () => 'Komisi A' };

test('recap counts answers, medians, and ratings', () => {
  const numbers = recap(
    [
      item({ first_response_at: '2026-10-01T06:00:00Z' }),
      item({
        status: 'closed',
        first_response_at: '2026-10-05T00:00:00Z',
        finished_at: '2026-10-11T00:00:00Z',
        rating: 'helped',
        category: null,
      }),
      item({ waiting: 'first' }),
    ],
    options,
  );
  assert.equal(numbers.total, 3);
  assert.equal(numbers.finished, 1);
  assert.equal(numbers.waiting, 1);
  assert.equal(numbers.answered, 2);
  assert.equal(numbers.answeredInTime, 1);
  assert.equal(numbers.firstResponse, 51);
  assert.equal(numbers.handling, 240);
  assert.deepEqual(numbers.byCategory, [
    { label: 'Fasilitas', count: 2 },
    { label: 'Tidak dicatat', count: 1 },
  ]);
  assert.equal(numbers.ratings[0].count, 1);
});

test('an empty range has no averages instead of zeros', () => {
  const numbers = recap([], options);
  assert.equal(numbers.firstResponse, null);
  assert.equal(durationText(null), 'Belum ada');
  assert.equal(durationText(5), '5 jam');
  assert.equal(durationText(60), '2,5 hari');
});

test('both ends of a date range are included in local time', () => {
  const at = (value) => item({ submitted_at: new Date(value).toISOString() });
  const cases = [
    at('2026-10-01T00:00:00'),
    at('2026-10-31T23:30:00'),
    at('2026-11-01T00:00:00'),
  ];
  assert.equal(inRange(cases, '2026-10-01', '2026-10-31').length, 2);
  assert.equal(inRange(cases, '', '').length, 3);
});
