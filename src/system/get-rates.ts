/** PostgreSQL query contract used by the exchange-rate lookup. */
export interface RatesDatabase {
  query(sql: string, values: readonly unknown[]): Promise<{ rows: Array<{ rate: unknown }> }>;
}

/**
 * Mirrors the PostgreSQL routine and numeric response used by the legacy service.
 * Database errors propagate instead of being reported as successful empty results.
 */
export async function getRates(database: RatesDatabase, currency: string): Promise<{ rate: number | null } | false> {
  // The old timestamp overload formats and parses the local time, discarding seconds.
  const result = await database.query(
    `SELECT COALESCE((SELECT ty_gia::numeric(19,12) FROM dbo.dmtgnt
      WHERE ma_nt = $1::citext AND ngay_ct <= (to_char(LOCALTIMESTAMP, 'Mon') || ' ' ||
        lpad(to_char(LOCALTIMESTAMP, 'FMDD'), 2) || ' ' || to_char(LOCALTIMESTAMP, 'YYYY') || ' ' ||
        lpad(to_char(LOCALTIMESTAMP, 'FMHH12'), 2) || ':' || to_char(LOCALTIMESTAMP, 'MI') ||
        to_char(LOCALTIMESTAMP, 'AM'))::timestamp
      ORDER BY ngay_ct DESC NULLS LAST LIMIT 1), 1::numeric(19,12)) AS rate`,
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
