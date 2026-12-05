import { DatabaseExecutor } from '../../database/database.service';

export async function acquirePk1AdvisoryXactLock(
  tx: DatabaseExecutor,
  statement: string,
  values: unknown[],
  timeoutMs?: number,
): Promise<void> {
  if (timeoutMs === undefined) {
    await tx.query(statement, values);
    return;
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647) {
    throw new Error('Invalid PK1 lock timeout');
  }

  const previous = await tx.query<{ value: string }>('SELECT current_setting($1) AS value', ['lock_timeout']);
  const previousTimeout = previous.rows[0]?.value;
  if (typeof previousTimeout !== 'string') throw new Error('Unable to read PostgreSQL lock timeout');

  await tx.query('SELECT set_config($1, $2, true)', ['lock_timeout', `${timeoutMs}ms`]);
  // Keep the timeout scoped to lock acquisition; transaction locks remain held until
  // commit/rollback, while the caller's prior transaction-local policy is restored.
  // PostgreSQL aborts the transaction on timeout, so callers must roll it back instead.
  await tx.query(statement, values);
  await tx.query('SELECT set_config($1, $2, true)', ['lock_timeout', previousTimeout]);
}
