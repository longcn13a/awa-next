import { Inject, Injectable } from '@nestjs/common';
import { MenuPermissionActor } from '../../auth/menu-permission.service';
import { DatabaseService } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';

export interface ExchangeDifference {
  year: number;
  ordinal: number;
  name: string;
  account: string;
  currency: string;
  differenceAccount: string;
  status: string;
}

const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const references = months.map(month => 'stt_rec' + month);
const copyFields = 'tag,stt,ten_bt,tk,tk_cltg,ma_nt,no_co,loai_kc,kc_vv_yn,kc_td_yn,date0,time0,user_id0,date,time,user_id,status,dao_ck,date1,time1,user_id1,date2,time2,user_id2,date3,time3,user_id3,date4,time4,user_id4,ma_qs';
const menu = '02.04.20';

@Injectable()
export class K020420Repository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async get(year: number, account: string): Promise<unknown> {
    const result = await this.db.query('SELECT * FROM dbo.dmcltg WHERE nam=$1 AND tk=$2::citext LIMIT 1', [year, account]);
    return result.rows[0];
  }

  async grid(year: number, copy: boolean, actor: MenuPermissionActor): Promise<unknown[]> {
    const query = `SELECT a.*, u.user_name, creator.user_name AS user_name0,
      account.ten_tk, account.ten_tk2, diff.ten_tk AS ten_tk_cltg, diff.ten_tk2 AS ten_tk_cltg2,
      CASE WHEN a.status='0' THEN '0 - Không còn sử dụng' ELSE '1 - Còn sử dụng' END AS ten_trang_thai,
      CASE WHEN a.status='0' THEN '0 - None' ELSE '1 - Using' END AS ten_trang_thai2
      FROM dbo.dmcltg a LEFT JOIN dbo.userinfo u ON a.user_id=u.user_id
      LEFT JOIN dbo.userinfo creator ON a.user_id0=creator.user_id
      LEFT JOIN dbo.dmtk account ON a.tk=account.tk
      LEFT JOIN dbo.dmtk diff ON a.tk_cltg=diff.tk WHERE a.nam=$1`;
    if (!copy) return (await this.db.query(query, [year])).rows;

    return this.db.transaction(async tx => {
      const inserted = await tx.query(`INSERT INTO dbo.dmcltg (nam,${copyFields})
        SELECT $1::integer,${copyFields} FROM dbo.dmcltg previous
        WHERE previous.nam=$1::integer-1 AND NOT EXISTS (
          SELECT 1 FROM dbo.dmcltg current WHERE current.nam=$1 AND current.tk=previous.tk
          AND current.tk_cltg=previous.tk_cltg)`, [year]);
      if (inserted.rowCount) await updateUserLog(tx, actor.user_name, menu, 'add');
      return (await tx.query(query, [year])).rows;
    });
  }

  async add(row: ExchangeDifference, actor: MenuPermissionActor): Promise<boolean> {
    return this.db.transaction(async tx => {
      const inserted = await tx.query(`INSERT INTO dbo.dmcltg
        (nam,stt,ten_bt,tk,ma_nt,tk_cltg,status,user_id,user_id0,date,date0,time,time0,tag,${references.join(',')})
        SELECT $1,$2,$3,$4,$5,$6,$7,$8,$8,current_date,current_date,
          to_char(localtime,'HH24:MI:SS'),to_char(localtime,'HH24:MI:SS'),0,${months.map(() => "''").join(',')}
        WHERE NOT EXISTS (SELECT 1 FROM dbo.dmcltg WHERE nam=$1 AND tk=$4)`,
      [row.year, row.ordinal, row.name, row.account, row.currency, row.differenceAccount, row.status, actor.user_id]);
      if (!inserted.rowCount) return false;
      await updateUserLog(tx, actor.user_name, menu, 'add');
      return true;
    });
  }

  async update(id: number, row: ExchangeDifference, actor: MenuPermissionActor): Promise<boolean> {
    return this.db.transaction(async tx => {
      const result = await tx.query(`UPDATE dbo.dmcltg SET stt=$3,ten_bt=$4,tk=$5,ma_nt=$6,tk_cltg=$7,status=$8,
        user_id=$9,date=current_date,time=to_char(localtime,'HH24:MI:SS') WHERE nam=$1 AND id=$2`,
      [row.year, id, row.ordinal, row.name, row.account, row.currency, row.differenceAccount, row.status, actor.user_id]);
      if (!result.rowCount) return false;
      await updateUserLog(tx, actor.user_name, menu, 'edit');
      return true;
    });
  }

  async delete(year: number, account: string, actor: MenuPermissionActor): Promise<'used' | 'missing' | 'deleted'> {
    return this.db.transaction(async tx => {
      const used = await tx.query(`SELECT 1 FROM dbo.dmcltg settings
        JOIN dbo.ct00 posting ON posting.stt_rec IN (${references.map(name => 'settings.' + name).join(',')})
        WHERE settings.nam=$1 AND settings.tk=$2::citext AND rtrim(posting.stt_rec::text)<>'' LIMIT 1`, [year, account]);
      if (used.rows.length) return 'used';
      const deleted = await tx.query('DELETE FROM dbo.dmcltg WHERE nam=$1 AND tk=$2::citext', [year, account]);
      if (!deleted.rowCount) return 'missing';
      await updateUserLog(tx, actor.user_name, menu, 'delete');
      return 'deleted';
    });
  }
}
