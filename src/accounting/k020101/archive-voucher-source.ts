import { ServiceUnavailableException } from '@nestjs/common';
import { DatabaseExecutor } from '../../database/database.service';

type Configuration = { m_phdbf: string | null; m_ctdbf: string | null; m_ctgtdbf: string | null };

// The original accepts arbitrary dmct table names. Restrict this PK1-only
// implementation until other configurations have their own verified mapping.
export async function archiveAndDeletePk1Source(tx: DatabaseExecutor, voucherId: string): Promise<void> {
  if (!voucherId.trim()) throw new ServiceUnavailableException('Invalid voucher identifier');
  const configurations = (await tx.query<Configuration>(
    'SELECT m_phdbf, m_ctdbf, m_ctgtdbf FROM dbo.dmct WHERE ma_ct = $1', ['PK1'],
  )).rows;
  const normalize = (name: string | null): string => (name ?? '').trim().toLowerCase();
  if (configurations.length !== 1 || normalize(configurations[0].m_phdbf) !== 'ph11'
      || normalize(configurations[0].m_ctdbf) !== 'ct11' || normalize(configurations[0].m_ctgtdbf) !== 'ct11gt') {
    throw new ServiceUnavailableException('Unsupported PK1 source configuration');
  }

  await tx.query('DELETE FROM dbo.dmqssoct WHERE stt_rec = $1::dbo.udt_stt_rec', [voucherId]);
  for (const [source, archive] of [['ct11', 'x_ct11'], ['ph11', 'x_ph11']] as const) {
    // Match getmergefields: archive column order, case-insensitive names, and
    // exclusion of source identity columns. Values remain parameterized.
    const fields = (await tx.query<{ archive_name: string; source_name: string }>(`SELECT a.attname AS archive_name, b.attname AS source_name
      FROM pg_attribute a JOIN pg_attribute b ON b.attrelid = to_regclass($2)
        AND b.attnum > 0 AND NOT b.attisdropped AND b.attidentity = '' AND lower(b.attname) = lower(a.attname)
      WHERE a.attrelid = to_regclass($1) AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`, [`dbo.${archive}`, `dbo.${source}`])).rows;
    if (!fields.length) throw new ServiceUnavailableException('Unsupported voucher archive schema');
    const quote = (identifier: string): string => `"${identifier.replace(/"/g, '""')}"`;
    await tx.query(`INSERT INTO dbo.${archive} (${fields.map(field => quote(field.archive_name)).join(', ')})
      SELECT ${fields.map(field => quote(field.source_name)).join(', ')} FROM dbo.${source} WHERE stt_rec = $1::dbo.udt_stt_rec`, [voucherId]);
    if (source === 'ph11') {
      const hasDate = (await tx.query<{ found: boolean }>(`SELECT EXISTS (SELECT 1 FROM information_schema.columns
        WHERE table_name = 'x_ph11' AND column_name LIKE 'date') AS found`, [])).rows[0]?.found;
      if (hasDate) await tx.query(`UPDATE dbo.x_ph11 SET date = to_char(clock_timestamp(), 'YYYYMMDD')::timestamp,
        time = to_char(clock_timestamp(), 'HH24:MI:SS') WHERE stt_rec = $1::dbo.udt_stt_rec`, [voucherId]);
    }
    await tx.query(`DELETE FROM dbo.${source} WHERE stt_rec = $1::dbo.udt_stt_rec`, [voucherId]);
  }
  await tx.query('DELETE FROM dbo.ct11gt WHERE stt_rec = $1::dbo.udt_stt_rec', [voucherId]);
}
