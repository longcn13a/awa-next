import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseExecutor, DatabaseService } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';

export interface K030124Input {
  year2: number;
  tk: string;
  ma_dvcs: string;
}

export interface K030124Actor {
  user_id: number;
  user_name: string;
}

interface FiscalDates {
  year: number;
  cutoff: string;
  previous_start: string;
}

async function fiscalDates(tx: DatabaseExecutor, year: number): Promise<FiscalDates> {
  const result = await tx.query<FiscalDates>(`
    SELECT $1::dbo.udt_nam::integer AS year,
      (make_date($1::dbo.udt_nam::integer, 1, extract(day FROM ngay_dn)::integer)
        + make_interval(months => extract(month FROM ngay_dn)::integer - 1)
        - interval '1 day')::date::text AS cutoff,
      (make_date($1::dbo.udt_nam::integer - 1, 1, extract(day FROM ngay_dn)::integer)
        + make_interval(months => extract(month FROM ngay_dn)::integer - 1))::date::text AS previous_start
    FROM dbo.dmstt
    WHERE ngay_dn IS NOT NULL`, [year]);
  if (result.rows.length !== 1) throw new ServiceUnavailableException('Accounting period is not configured');
  return result.rows[0];
}

async function calculateBalances(
  tx: DatabaseExecutor,
  dates: FiscalDates,
  input: K030124Input,
): Promise<void> {
  await tx.query(`
    CREATE TEMP TABLE k030124_balances ON COMMIT DROP AS
    WITH config AS (
      SELECT extract(month FROM ngay_dn)::integer AS start_month,
        extract(day FROM ngay_dn)::integer AS start_day
      FROM dbo.dmstt WHERE ngay_dn IS NOT NULL
    ), last_close AS (
      SELECT max(ngay_ks) AS day FROM dbo.cdku11 WHERE ngay_ks < $1::date
    ), close_context AS (
      SELECT last_close.day,
        (last_close.day IS NOT NULL AND
          (make_date(
            extract(year FROM last_close.day)::integer -
              CASE WHEN (extract(month FROM last_close.day)::integer, extract(day FROM last_close.day)::integer)
                    < (config.start_month, config.start_day) THEN 1 ELSE 0 END,
            1, config.start_day)
            + make_interval(months => config.start_month - 1))::date = $2::date
        ) AS use_close
      FROM last_close CROSS JOIN config
    ), opening AS (
      SELECT coalesce(balance.ma_dvcs::citext, ''::citext) AS ma_dvcs,
        coalesce(balance.ma_ku::citext, ''::citext) AS ma_ku,
        coalesce(balance.tk::citext, ''::citext) AS tk,
        coalesce(balance.du_no00::numeric, 0::numeric) AS debit,
        coalesce(balance.du_co00::numeric, 0::numeric) AS credit,
        coalesce(balance.du_no_nt00::numeric, 0::numeric) AS debit_fx,
        coalesce(balance.du_co_nt00::numeric, 0::numeric) AS credit_fx
      FROM dbo.cdku11 AS balance CROSS JOIN close_context
      WHERE close_context.use_close
        AND balance.ngay_ks = close_context.day
        AND balance.ma_dvcs::citext = $4::citext
        AND balance.tk::citext LIKE (rtrim($3::text) || '%')::citext
      UNION ALL
      SELECT coalesce(balance.ma_dvcs::citext, ''::citext),
        coalesce(balance.ma_ku::citext, ''::citext),
        coalesce(balance.tk::citext, ''::citext),
        coalesce(balance.du_no00::numeric, 0::numeric),
        coalesce(balance.du_co00::numeric, 0::numeric),
        coalesce(balance.du_no_nt00::numeric, 0::numeric),
        coalesce(balance.du_co_nt00::numeric, 0::numeric)
      FROM dbo.v_cdku AS balance CROSS JOIN close_context
      WHERE NOT close_context.use_close
        AND balance.nam = extract(year FROM $2::date)::integer
        AND balance.ma_dvcs::citext = $4::citext
        AND balance.tk::citext LIKE (rtrim($3::text) || '%')::citext
    ), movements AS (
      SELECT coalesce(posting.ma_dvcs::citext, ''::citext) AS ma_dvcs,
        coalesce(posting.ma_ku::citext, ''::citext) AS ma_ku,
        coalesce(posting.tk::citext, ''::citext) AS tk,
        coalesce(posting.ps_no::numeric, 0::numeric) AS debit,
        coalesce(posting.ps_co::numeric, 0::numeric) AS credit,
        coalesce(posting.ps_no_nt::numeric, 0::numeric) AS debit_fx,
        coalesce(posting.ps_co_nt::numeric, 0::numeric) AS credit_fx
      FROM dbo.v_ct00 AS posting CROSS JOIN close_context
      WHERE posting.ngay_ct BETWEEN
        CASE WHEN close_context.use_close THEN close_context.day + interval '1 day' ELSE $2::date::timestamp END
        AND $1::date::timestamp
        AND posting.ma_dvcs::citext = $4::citext
        AND posting.tk::citext LIKE (rtrim($3::text) || '%')::citext
    ), totals AS (
      SELECT ma_dvcs, ma_ku, tk,
        sum(debit) - sum(credit) AS net,
        sum(debit_fx) - sum(credit_fx) AS net_fx
      FROM (
        SELECT ma_dvcs, ma_ku, tk, debit, credit, debit_fx, credit_fx FROM opening
        UNION ALL
        SELECT ma_dvcs, ma_ku, tk, debit, credit, debit_fx, credit_fx FROM movements
      ) balances
      GROUP BY ma_dvcs, ma_ku, tk
    )
    SELECT ma_dvcs, ma_ku, tk,
      greatest(net, 0::numeric) AS du_no00,
      greatest(-net, 0::numeric) AS du_co00,
      greatest(net_fx, 0::numeric) AS du_no_nt00,
      greatest(-net_fx, 0::numeric) AS du_co_nt00
    FROM totals
    WHERE ma_ku <> ''::citext`, [dates.cutoff, dates.previous_start, input.tk, input.ma_dvcs]);
}

@Injectable()
export class K030124Repository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async update(input: K030124Input, actor: K030124Actor): Promise<void> {
    await this.database.transaction(async tx => {
      const dates = await fiscalDates(tx, input.year2);
      await calculateBalances(tx, dates, input);
      await tx.query(`DELETE FROM dbo.cdku
        WHERE nam = $1::dbo.udt_nam
          AND tk::citext LIKE (rtrim($2::text) || '%')::citext
          AND ma_dvcs::citext = $3::citext`, [dates.year, input.tk, input.ma_dvcs]);
      await tx.query(`
        INSERT INTO dbo.cdku
          (stt_rec, nam, ma_dvcs, ma_ku, tk, du_no00, du_co00, du_no_nt00, du_co_nt00,
            date, time, user_id, date0, time0, user_id0)
        SELECT nextval(pg_get_serial_sequence('dbo.cdku', 'stt_rec')::regclass)::integer,
          $1::dbo.udt_nam, balances.ma_dvcs, balances.ma_ku, balances.tk,
          balances.du_no00, balances.du_co00, balances.du_no_nt00, balances.du_co_nt00,
          stamp.at::date::timestamp, to_char(stamp.at, 'HH24:MI:SS')::dbo.udt_time, $2::integer,
          stamp.at::date::timestamp, to_char(stamp.at, 'HH24:MI:SS')::dbo.udt_time, $2::integer
        FROM pg_temp.k030124_balances AS balances
        CROSS JOIN (SELECT clock_timestamp() AS at) AS stamp
        RETURNING stt_rec`, [dates.year, actor.user_id]);
      await updateUserLog(tx, actor.user_name, '03.01.24', 'update year');
    });
  }
}
