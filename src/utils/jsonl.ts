/** Encode JSON records with a trailing newline so replay can detect a torn final write. */
export function jsonl(records: unknown[]) {
  return records.map((record) => JSON.stringify(record) + '\n').join('');
}
