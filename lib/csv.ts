type Cell = string | number | null | undefined;

/** Quotes every cell and defuses text a spreadsheet would run as a formula. */
export const toCsv = (rows: Cell[][]) =>
  rows
    .map((row) =>
      row
        .map((cell) => {
          const text = String(cell ?? '');
          const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
          return `"${safe.replaceAll('"', '""')}"`;
        })
        .join(','),
    )
    .join('\n');

export function downloadCsv(name: string, rows: Cell[][]) {
  // The byte order mark lets Excel read the letters correctly.
  const blob = new Blob(['\uFEFF' + toCsv(rows)], {
    type: 'text/csv;charset=utf-8',
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}
