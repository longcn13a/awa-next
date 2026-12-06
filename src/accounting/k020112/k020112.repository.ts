import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { MenuPermissionActor } from '../../auth/menu-permission.service';
import { DatabaseExecutor, DatabaseService } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';
import { allocationDivision } from '../k020110/allocation-division';
import { legacyNumbers } from '../k020110/legacy-numbers';
import { amountFields, Fields, integerFields, nextDefinitionId } from './k020112-input';

const numericFields = ['stt', 'user_id', 'user_id0', ...amountFields, ...Object.keys(integerFields)];
type Row = Record<string, unknown>;
type WriteResult = 'ok' | 'duplicate' | 'missing' | 'sequence';
type Search = { nam: number; ky: number; division?: string; keyword?: string; select: string;
  sort: string; limit: number; offset: number };

async function requireDivision(tx: DatabaseExecutor, actor: MenuPermissionActor, division: unknown): Promise<void> {
  const result = await tx.query<{ allowed: boolean }>(`SELECT ${allocationDivision('$1', '$2')} AS allowed`,
    [actor.user_id, division]);
  if (!result.rows[0].allowed) throw new ForbiddenException();
}

async function duplicate(tx: DatabaseExecutor, division: unknown, code: unknown, id: string | null): Promise<boolean> {
  const result = await tx.query(`
    SELECT 1 FROM dbo.dmpbdk WHERE ma_dvcs = $1::citext AND ma_bt = $2::citext
      AND ($3::citext IS NULL OR stt_rec_bt IS DISTINCT FROM $3::citext) LIMIT 1`, [division, code, id]);
  return result.rows.length > 0;
}

@Injectable()
export class K020112Repository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async get(id: string, actor: MenuPermissionActor): Promise<Row | null> {
    const result = await this.db.query(`SELECT v.* FROM dbo.v_dmpbdk AS v
      WHERE v.stt_rec_bt = $1 AND ${allocationDivision('$2', 'v.ma_dvcs')} LIMIT 1`, [id, actor.user_id]);
    return result.rows[0] ? legacyNumbers(result.rows[0], numericFields) : null;
  }

  async search(input: Search, actor: MenuPermissionActor): Promise<{ total: number; rows: Row[] }> {
    const params = [input.nam * 100 + input.ky, input.division ?? null, input.keyword ?? null, actor.user_id];
    const where = `WHERE $1::integer BETWEEN v.nam_bd * 100 + v.ky_bd AND v.nam_kt * 100 + v.ky_kt
      AND ($2::text IS NULL OR v.ma_dvcs::text ILIKE $2::text)
      AND ($3::text IS NULL OR strpos(lower(v.ma_dvcs::text), lower($3::text)) > 0)
      AND ${allocationDivision('$4', 'v.ma_dvcs')}`;
    const count = await this.db.query<{ total: number }>(`SELECT count(*)::integer AS total FROM dbo.v_dmpbdk AS v ${where}`, params);
    const total = count.rows[0].total;
    if (!total) return { total, rows: [] };
    const result = await this.db.query(`SELECT ${input.select} FROM dbo.v_dmpbdk AS v ${where}
      ORDER BY ${input.sort} LIMIT $5 OFFSET $6`, [...params, input.limit, input.offset]);
    return { total, rows: result.rows.map(row => legacyNumbers(row, numericFields)) };
  }

  async add(fields: Fields, actor: MenuPermissionActor): Promise<WriteResult> {
    return this.db.transaction(async tx => {
      await requireDivision(tx, actor, fields.ma_dvcs);
      if (await duplicate(tx, fields.ma_dvcs, fields.ma_bt, null)) return 'duplicate';
      const result = await tx.query<{ workstation: string; previous: string | null }>(`
        SELECT coalesce((SELECT left(value::text, 1) FROM dbo.options
          WHERE rtrim(name)::citext = 'M_WS_ID' LIMIT 1), 'A') AS workstation,
          (SELECT max(stt_rec_bt)::text FROM dbo.dmpbdk) AS previous`, []);
      const { workstation, previous } = result.rows[0];
      const id = nextDefinitionId(workstation, previous);
      if (!id) return 'sequence';
      const columns = Object.keys(fields);
      const values: unknown[] = [...Object.values(fields), id, actor.user_id, actor.user_name];
      const bind = columns.map((_, i) => `$${i + 1}`);
      const [idBind, userId, username] = [1, 2, 3].map(offset => `$${columns.length + offset}`);
      await tx.query(`INSERT INTO dbo.dmpbdk (${columns.join(', ')},
        stt_rec_bt, user_id, user_id0, user_name, user_name0, date, date0)
        VALUES (${bind.join(', ')}, ${idBind}, ${userId}, ${userId}, ${username}, ${username}, localtimestamp, localtimestamp)`, values);
      await updateUserLog(tx, actor.user_name, '02.01.12', 'add');
      return 'ok';
    });
  }

  async update(id: string, fields: Fields, actor: MenuPermissionActor): Promise<WriteResult> {
    return this.db.transaction(async tx => {
      const scope = allocationDivision('$2', 'v.ma_dvcs');
      const current = await tx.query<{ ma_dvcs: string; ma_bt: string }>(`
        SELECT v.ma_dvcs, v.ma_bt FROM dbo.dmpbdk AS v WHERE v.stt_rec_bt = $1 AND ${scope} LIMIT 2`,
      [id, actor.user_id]);
      if (current.rows.length !== 1) return 'missing';
      const division = Object.hasOwn(fields, 'ma_dvcs') ? fields.ma_dvcs : current.rows[0].ma_dvcs;
      const code = Object.hasOwn(fields, 'ma_bt') ? fields.ma_bt : current.rows[0].ma_bt;
      await requireDivision(tx, actor, division);
      if (await duplicate(tx, division, code, id)) return 'duplicate';
      const setters = Object.keys(fields).map((name, index) => `${name} = $${index + 4}`);
      setters.push('date = localtimestamp', 'user_id = $2', 'user_name = $3');
      const result = await tx.query(`UPDATE dbo.dmpbdk AS v SET ${setters.join(', ')}
        WHERE v.stt_rec_bt = $1 AND ${scope}`, [id, actor.user_id, actor.user_name, ...Object.values(fields)]);
      if (result.rowCount !== 1) return rejectAffectedRows(result.rowCount);
      await updateUserLog(tx, actor.user_name, '02.01.12', 'edit');
      return 'ok';
    });
  }

  async delete(id: string, actor: MenuPermissionActor): Promise<'used' | 'ok' | 'missing'> {
    return this.db.transaction(async tx => {
      const scope = allocationDivision('$2', 'v.ma_dvcs');
      const found = await tx.query(`SELECT 1 FROM dbo.dmpbdk AS v WHERE v.stt_rec_bt = $1 AND ${scope} LIMIT 2`,
        [id, actor.user_id]);
      if (found.rows.length !== 1) return 'missing';
      const used = await tx.query('SELECT 1 FROM dbo.ctpbdk WHERE stt_rec_bt = $1 LIMIT 1', [id]);
      if (used.rows.length) return 'used';
      const result = await tx.query(`DELETE FROM dbo.dmpbdk AS v WHERE v.stt_rec_bt = $1 AND ${scope}
        AND NOT EXISTS (SELECT 1 FROM dbo.ctpbdk AS p WHERE p.stt_rec_bt = v.stt_rec_bt)`, [id, actor.user_id]);
      return result.rowCount === 1 ? 'ok' : rejectAffectedRows(result.rowCount);
    });
  }
}

function rejectAffectedRows(count: number | null): 'missing' {
  if (count !== 0) throw new Error('K020112 definition identity is ambiguous');
  return 'missing';
}