import { DatabaseExecutor } from '../../database/database.service';
import { acquirePk1AdvisoryXactLock } from './pk1-lock-timeout';

// Experimental test helper; intentionally not wired into the production workflow.
// Shared namespace (AWA, 020101) for cooperating K020101 writers in one DB.
// This does not protect against other applications that do not take this lock.
// An optional timeout applies only while acquiring the lock; no workflow enables it by default.
export async function lockPk1Write(tx: DatabaseExecutor, timeoutMs?: number): Promise<void> {
  await acquirePk1AdvisoryXactLock(
    tx,
    'SELECT pg_advisory_xact_lock($1::integer, $2::integer)',
    [0x415741, 20101],
    timeoutMs,
  );
}
