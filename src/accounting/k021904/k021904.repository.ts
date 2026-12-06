import { Inject, Injectable } from '@nestjs/common';
import { CatalogSearch, catalogSearchOptions } from '../../catalog/shared/search-options';
import { DatabaseService } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';

const columns = new Set('ma_nh ten_nh ten_nh2 user_name search time date'.split(' '));

@Injectable()
export class K021904Repository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async search(input: CatalogSearch): Promise<object> {
    const { selected, ordering, pattern, offset, limit } = catalogSearchOptions(input, columns, 'ten_nh ASC');
    const where = "WHERE $1::citext IS NULL OR ma_nh LIKE $1::citext OR ten_nh LIKE $1::citext OR ten_nh2 LIKE $1::citext";
    const [rows, count] = await Promise.all([
      this.db.query(`SELECT ${selected} FROM dbo.v_dmnhtk0 ${where} ORDER BY ${ordering}, ma_nh LIMIT $2 OFFSET $3`, [pattern, limit, offset]),
      this.db.query<{ total: number }>(`SELECT count(*)::integer AS total FROM dbo.v_dmnhtk0 ${where}`, [pattern]),
    ]);
    return { rows: rows.rows, total: count.rows[0].total };
  }

  update(code: string, name: string, name2: string | null | undefined, user: string): Promise<boolean> {
    return this.db.transaction(async tx => {
      const result = await tx.query(`UPDATE dbo.dmnhtk0 SET ten_nh = $2,
        ten_nh2 = CASE WHEN $3::boolean THEN $4::citext ELSE ten_nh2 END,
        date = localtimestamp, user_name = $5 WHERE ma_nh = $1::citext`,
      [code, name, name2 !== undefined, name2, user]);
      if (result.rowCount === 0) return false;
      await updateUserLog(tx, user, '02.19.04', 'edit');
      return true;
    });
  }
}
