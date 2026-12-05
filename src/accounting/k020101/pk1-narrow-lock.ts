import { DatabaseExecutor } from '../../database/database.service';
import { acquirePk1AdvisoryXactLock } from './pk1-lock-timeout';

// Experimental only: not wired into a workflow. Cooperating writers must take
// the number lock before the common payable ID lock and retain both until commit.
// Case folding uses the database's lower() behavior; other collation semantics
// need verification before relying on this key to represent citext equality.
export async function lockPk1VoucherNumber(tx: DatabaseExecutor, voucherNumber: string, timeoutMs?: number): Promise<void> {
  if (typeof voucherNumber !== 'string' || !voucherNumber.trim()) throw new Error('Invalid voucher number lock key');
  await acquirePk1AdvisoryXactLock(
    tx,
    'SELECT pg_advisory_xact_lock($1::integer, hashtext(lower($2::citext::text)))',
    [0x415742, voucherNumber],
    timeoutMs,
  );
}

// MAX(stt_rec) is global for PK1/ma_tt=0 in the current posting helper, so its
// allocation must use one common lock even when voucher numbers differ.
export async function lockPk1PayableIds(tx: DatabaseExecutor, timeoutMs?: number): Promise<void> {
  await acquirePk1AdvisoryXactLock(
    tx,
    'SELECT pg_advisory_xact_lock($1::integer, $2::integer)',
    [0x415743, 20101],
    timeoutMs,
  );
}
