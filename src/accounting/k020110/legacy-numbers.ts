// shortcut: preserve the legacy JSON number contract; use exact decimal strings internally.
// Changing the wire format requires client agreement and precision tests.
export function legacyNumbers(row: Record<string, unknown>, fields: readonly string[]): Record<string, unknown> {
  for (const field of fields) {
    if (typeof row[field] === 'string') row[field] = Number(row[field]);
  }
  return row;
}