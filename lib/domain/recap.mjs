const HOUR = 3_600_000;
const finished = ['resolved', 'closed', 'rejected_out_of_scope'];

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Whole hours between two moments, or null while the second is missing. */
export const hoursBetween = (from, to) =>
  to ? Math.max(0, (new Date(to) - new Date(from)) / HOUR) : null;

/** "3 jam", "2 hari": the unit people would use when saying it out loud. */
export function durationText(hours) {
  if (hours === null) return 'Belum ada';
  if (hours < 1) return 'Kurang dari 1 jam';
  if (hours < 48) return `${Math.round(hours)} jam`;
  return `${(hours / 24).toLocaleString('id-ID', { maximumFractionDigits: 1 })} hari`;
}

/**
 * Cases that came in between two local dates (YYYY-MM-DD), both included.
 * @template {{ submitted_at: string }} T
 * @param {T[]} cases
 * @param {string} from
 * @param {string} to
 */
export function inRange(cases, from, to) {
  const start = from ? new Date(`${from}T00:00:00`) : null;
  const end = to ? new Date(`${to}T23:59:59.999`) : null;
  return cases.filter((item) => {
    const at = new Date(item.submitted_at);
    return (!start || at >= start) && (!end || at <= end);
  });
}

const tally = (cases, name) => {
  const counts = new Map();
  for (const item of cases)
    counts.set(name(item), (counts.get(name(item)) ?? 0) + 1);
  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'id'));
};

/** Numbers about the given cases. Medians, so one stuck case cannot hide the rest. */
export function recap(cases, { targetDays, status, handler }) {
  const answered = cases
    .map((item) => hoursBetween(item.submitted_at, item.first_response_at))
    .filter((hours) => hours !== null);
  const done = cases.filter((item) => finished.includes(item.status));
  const handled = done
    .map((item) => hoursBetween(item.submitted_at, item.finished_at))
    .filter((hours) => hours !== null);
  const rated = cases.filter((item) => item.rating);
  return {
    total: cases.length,
    finished: done.length,
    waiting: cases.filter((item) => item.waiting || item.new_reply).length,
    answered: answered.length,
    answeredInTime: answered.filter((hours) => hours <= targetDays * 24).length,
    firstResponse: median(answered),
    handled: handled.length,
    handling: median(handled),
    rated: rated.length,
    ratings: ['helped', 'partly', 'not_yet'].map((key) => ({
      key,
      count: rated.filter((item) => item.rating === key).length,
    })),
    byCategory: tally(cases, (item) => item.category ?? 'Tidak dicatat'),
    byStatus: tally(cases, (item) => status(item.status)),
    byHandler: tally(cases, handler),
  };
}
