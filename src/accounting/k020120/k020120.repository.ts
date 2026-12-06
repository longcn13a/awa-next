import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { MenuPermissionActor } from '../../auth/menu-permission.service';
import { legacyNumbers } from '../k020110/legacy-numbers';
import { updateUserLog } from '../../system/audit-log';

export const balanceFields = [
  'du_no00', 'du_co00', 'du_no_nt00', 'du_co_nt00', 'du_no1', 'du_co1', 'du_no_nt1', 'du_co_nt1',
] as const;

const numericFields = ['nam', 'user_id', 'user_id0', 'tk_cn', 'loai_tk', ...balanceFields];
type BalanceField = typeof balanceFields[number];
type BalanceKey = { tk: string; division: string; year: number };
type BalanceSearch = {
  year?: number; division?: string; search?: string; select: string; sort: string; limit: number; skip: number;
};
type Row = Record<string, unknown>;

// The active user's unit list is comma separated. Administrators may see every unit.
const allowedDivision = (actor: string, column: string) => `EXISTS (
  SELECT 1 FROM dbo.userinfo AS u
  WHERE u.user_id = ${actor} AND coalesce(u.trang_thai, '1') = '1'
  AND (u.is_admin::text = '1' OR EXISTS (
    SELECT 1 FROM unnest(string_to_array(u.ma_dvcs::text, ',')) AS permitted(code)
    WHERE btrim(permitted.code)::citext = btrim(${column}::text)::citext
  ))
)`;

const currentPeriod = `SELECT extract(year FROM ngay_ky1)::int AS year,
  extract(month FROM ngay_ky1)::int AS month FROM dbo.dmstt LIMIT 1`;
const editFailure = new Error('K020120 balance changed unexpectedly');

@Injectable()
export class K020120Repository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async get(key: BalanceKey, userId: number): Promise<Row | null> {
    const result = await this.database.query<Row>(`
      SELECT v.*, (period.month = 1) AS "isReadOnly"
      FROM dbo.v_cdtk AS v CROSS JOIN (${currentPeriod}) AS period
      WHERE period.month IS NOT NULL AND v.tk = $1 AND v.nam = $2 AND v.ma_dvcs = $3
        AND ${allowedDivision('$4', 'v.ma_dvcs')}
      LIMIT 1`, [key.tk, key.year, key.division, userId]);
    return result.rows[0] ? legacyNumbers(result.rows[0], numericFields) : null;
  }

  async search(input: BalanceSearch, userId: number): Promise<{ total: number; rows: Row[] } | null> {
    const values = [input.year ?? null, input.division ?? null, input.search ?? null, userId];
    const where = `WHERE v.loai_tk = 1
      AND v.nam = coalesce($1::integer, (SELECT extract(year FROM ngay_ky1)::int FROM dbo.dmstt LIMIT 1))
      AND ($2::text IS NULL OR v.ma_dvcs::text ILIKE $2::text)
      AND ($3::text IS NULL OR strpos(lower(v.tk::text), lower($3::text)) > 0
        OR strpos(lower(v.ma_dvcs::text), lower($3::text)) > 0)
      AND ${allowedDivision('$4', 'v.ma_dvcs')}`;
    const count = await this.database.query<{ total: number; period: boolean }>(`
      SELECT count(*)::integer AS total,
        ($1::integer IS NOT NULL OR (SELECT ngay_ky1 FROM dbo.dmstt LIMIT 1) IS NOT NULL) AS period
      FROM dbo.v_cdtk AS v ${where}`, values);
    if (!count.rows[0].period) return null;
    if (!count.rows[0].total) return { total: 0, rows: [] };
    const page = await this.database.query<Row>(`
      SELECT ${input.select} FROM dbo.v_cdtk AS v ${where}
      ORDER BY ${input.sort} LIMIT $5 OFFSET $6`, [...values, input.limit, input.skip]);
    return { total: count.rows[0].total, rows: page.rows.map(row => legacyNumbers(row, numericFields)) };
  }

  async update(key: Omit<BalanceKey, 'year'>, amounts: Partial<Record<BalanceField, string | null>>,
    actor: MenuPermissionActor): Promise<'updated' | 'debt' | 'missing'> {
    try {
      return await this.database.transaction(async tx => {
        const current = await tx.query<{ year: number; debt: string | null }>(`
          SELECT v.nam::int AS year, v.tk_cn::text AS debt
          FROM dbo.v_cdtk AS v CROSS JOIN (${currentPeriod}) AS period
          WHERE v.tk = $1 AND v.ma_dvcs = $2 AND v.nam = period.year
            AND ${allowedDivision('$3', 'v.ma_dvcs')}
          LIMIT 2`, [key.tk, key.division, actor.user_id]);
        if (current.rows.length !== 1) return 'missing';
        const { year, debt } = current.rows[0];
        if (debt === '1' || debt === 'true') return 'debt';
        const values: unknown[] = [key.tk, key.division, year, actor.user_id];
        const setters = ['date = localtimestamp', 'user_id = $4'];
        for (const name of balanceFields) {
          if (!Object.hasOwn(amounts, name)) continue;
          values.push(amounts[name]);
          setters.push(`${name} = $${values.length}::numeric(16,2)`);
        }
        const result = await tx.query(`
          UPDATE dbo.cdtk AS b SET ${setters.join(', ')}
          WHERE b.tk = $1 AND b.ma_dvcs = $2 AND b.nam = $3
            AND ${allowedDivision('$4', 'b.ma_dvcs')}`, values);
        if (result.rowCount !== 1) throw editFailure;
        await updateUserLog(tx, actor.user_name, '02.01.20', 'edit');
        return 'updated';
      });
    } catch (error) {
      if (error === editFailure) return 'missing';
      throw error;
    }
  }
}