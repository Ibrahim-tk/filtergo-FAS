/** Small words kept lower-case inside a column header ("Amount to bill" stays as is apart from its first word). */
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'per', 'the', 'to', 'vs']);

/** Column header text in title case: "Invoice date" → "Invoice Date", "A/R paid" → "A/R Paid". */
export function headerCase(label: string): string {
  return label
    .split(' ')
    .map((w, i) => (i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}
