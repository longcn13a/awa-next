import { DatabaseExecutor } from '../database/database.service';

// Called inside the caller's transaction: failed audit must roll back the operation.
export async function updateUserLog(tx: DatabaseExecutor, user: string, menu: string, action: string): Promise<void> {
  const detail = await tx.query("SELECT 1 FROM dbo.sysvar WHERE name = 'M_DETAIL_USERLOG' AND value = '1' LIMIT 1", []);
  if (detail.rows.length) await tx.query(`INSERT INTO dbo.userlogs (date, time, user_id, menu_id, action, host)
    VALUES (clock_timestamp()::timestamp::date, to_char(clock_timestamp()::timestamp, 'HH24:MI:SS'),
      $1, $2, $3, COALESCE(NULLIF(current_setting('application_name', true), ''), host(inet_client_addr()), 'localhost'))`, [user, menu, action]);
  let actualAction = action;
  if (!action.replace(/^ +/, '')) {
    const result = await tx.query<{ bar: string | null }>(`SELECT bar FROM dbo.command
      WHERE menu_id = $1::citext AND COALESCE(LTRIM(procedure), '')::citext NOT LIKE ''`, [menu]);
    actualAction = result.rows.length ? result.rows[result.rows.length - 1].bar || '' : action;
  }
  if (!actualAction.replace(/^ +/, '')) return;
  const existing = await tx.query('SELECT 1 FROM dbo.userlog2 WHERE user_name = $1::citext AND menu_id = $2::citext', [user, menu]);
  if (existing.rows.length) {
    await tx.query('UPDATE dbo.userlog2 SET date = clock_timestamp(), count = count + 1 WHERE user_name = $1::citext AND menu_id = $2::citext', [user, menu]);
  } else {
    await tx.query('INSERT INTO dbo.userlog2 (date, date0, user_name, menu_id, action) VALUES (clock_timestamp(), clock_timestamp(), $1, $2, $3)', [user, menu, actualAction]);
  }
}
