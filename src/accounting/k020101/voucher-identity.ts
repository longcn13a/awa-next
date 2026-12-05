import { DatabaseExecutor } from '../../database/database.service';

/** Inserts the PK1 master and assigns its record number inside the caller's transaction. */
export async function createPk1Identity(tx: DatabaseExecutor, workstation: string): Promise<string> {
  if (typeof workstation !== 'string') throw new Error('Invalid workstation identifier');
  const config = await tx.query<{ m_phdbf: string; length: number }>(`SELECT d.m_phdbf, c.length
    FROM dbo.dmct d CROSS JOIN syscolumns c
    WHERE d.ma_ct = 'PK1' AND c.id = object_id('ph11') AND c.name = 'stt_rec'`, []);
  if (config.rows.length !== 1 || config.rows[0].m_phdbf?.trim().toLowerCase() !== 'ph11' || !Number.isInteger(config.rows[0].length) || config.rows[0].length < 4) {
    throw new Error('Unsupported PK1 master configuration');
  }
  const inserted = await tx.query<{ row_id: number }>(`INSERT INTO dbo.ph11 (ws_id, ma_ct) VALUES ($1::citext, 'PK1') RETURNING row_id`, [workstation]);
  if (inserted.rows.length !== 1 || !Number.isInteger(inserted.rows[0].row_id)) throw new Error('PK1 identity insert failed');
  const id = inserted.rows[0].row_id;
  // GetSttRec uses STR(identity, stt_rec column length - 4), padded with zeroes;
  // SQL Server STR emits asterisks on overflow instead of truncating the identity.
  const updated = await tx.query<{ stt_rec: string }>(`UPDATE dbo.ph11 SET stt_rec = $1::citext || 'PK1' ||
    CASE WHEN length(round($2::double precision::numeric, 0)::text) > $3::integer - 4
      THEN repeat('*', $3::integer - 4)
      ELSE lpad(round($2::double precision::numeric, 0)::text, $3::integer - 4, '0') END
    WHERE row_id = $2 AND ws_id = $1::citext RETURNING stt_rec`, [workstation, id, config.rows[0].length]);
  if (updated.rows.length !== 1) throw new Error('PK1 identity update failed');
  return updated.rows[0].stt_rec;
}
