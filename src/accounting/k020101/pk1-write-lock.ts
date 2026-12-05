import { DatabaseExecutor } from '../../database/database.service';

// Experimental test helper; intentionally not wired into the production workflow.
// Shared namespace (AWA, 020101) for cooperating K020101 writers in one DB.
// This does not protect against other applications that do not take this lock.
// No timeout is configured here: callers must establish a wait policy before use.
export async function lockPk1Write(tx: DatabaseExecutor): Promise<void> {
  await tx.query('SELECT pg_advisory_xact_lock($1::integer, $2::integer)', [0x415741, 20101]);
}
