/** PostgreSQL query contract used by the exchange-rate lookup. */
export interface RatesDatabase {
  query(sql: string, values: readonly unknown[]): Promise<{ rows: Array<{ rate: unknown }> }>;
}

/**
 * Mirrors the PostgreSQL routine and numeric response used by the legacy service.
 * The HTTP route is intentionally not registered until authentication is available.
 */
export async function getRates(database: RatesDatabase, currency: string): Promise<{ rate: number | null } | false> {
  const result = await database.query(
    'SELECT dbo.getrates($1::citext, LOCALTIMESTAMP) AS rate',
    [currency],
  );
  if (result.rows.length === 0) return false;

  const rate = result.rows[0].rate;
  if (rate === null) return { rate: null };
  const value = typeof rate === 'string' ? Number(rate) : rate;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('Exchange-rate query returned an invalid rate');
  }
  return { rate: value };
}
