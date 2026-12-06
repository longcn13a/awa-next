import { BadRequestException, ConflictException } from '@nestjs/common';
import { DatabaseExecutor } from '../../database/database.service';
import { MenuPermissionActor } from '../../auth/menu-permission.service';
import { updateUserLog } from '../../system/audit-log';
import type { ExchangePeriod } from './k020425.repository';

export async function calculateExchangeAllocation(
  tx: DatabaseExecutor, input: ExchangePeriod, ids: number[], book: string, actor: MenuPermissionActor,
): Promise<boolean> {
  const { year, period, unit } = input;
  if (!Number.isInteger(period) || period < 1 || period > 12) throw new RangeError('Invalid accounting period');
  const month = String(period).padStart(2, '0');
  const ref = 'stt_rec' + month;
  const number = 'so_ct' + month;

  const selected = await tx.query(`
    CREATE TEMP TABLE k020425_selected ON COMMIT DROP AS
    SELECT a.id, a.stt, a.tk, a.tk_cltg, a.ten_bt, a.${ref} AS stt_rec, a.${number} AS so_ct,
      a.date1, a.time1, a.user_id1, a.date2, a.time2, a.user_id2,
      coalesce(nullif(a.ty_gia, 0), r.ty_gia, 0) AS rate,
      t.ma_nt, t.tk_cn,
      CASE WHEN t.tk_cn <> 1 OR EXISTS (SELECT 1 FROM dbo.options WHERE name = 'M_UNG_CLTG' AND value = '1') THEN '0'
        WHEN t.nh_tk0 = '12' THEN '1' WHEN t.nh_tk0 = '34' THEN '2' ELSE '0' END AS side,
      coalesce(c.loai_tg, 1) AS rate_type, offset_account.ma_phi, offset_account.ma_px, offset_account.ma_bpht
    FROM dbo.dmcltg a JOIN dbo.dmtk t ON a.tk = t.tk AND t.loai_tk = 1
    LEFT JOIN dbo.dmtk offset_account ON offset_account.tk = a.tk_cltg
    LEFT JOIN dbo.dmnt c ON c.ma_nt = t.ma_nt
    LEFT JOIN dbo.dmtgntcl r ON r.ma_nt = a.ma_nt AND r.nam = a.nam AND r.ky = $2
    WHERE a.nam = $1 AND a.id = ANY($3::int[]) AND btrim(coalesce(a.tk_cltg::text, '')) <> ''`, [year, period, ids]);
  if (!selected.rowCount) return false;

  const ambiguous = await tx.query(`
    SELECT 1 FROM pg_temp.k020425_selected GROUP BY tk HAVING count(*) > 1
    UNION ALL
    SELECT 1 FROM pg_temp.k020425_selected WHERE btrim(coalesce(stt_rec::text, '')) <> ''
    GROUP BY stt_rec HAVING count(*) > 1`, []);
  if (ambiguous.rows.length) {
    throw new BadRequestException({ code: 'VALIDATE002', message: 'Selected definitions overlap.', field: 'str_id', data: null });
  }

  const sequence = await tx.query<{ previous: number; needed: number; workstation: string }>(`
    SELECT coalesce((SELECT max(substring(${ref}::text, 6, 3)::integer) FROM dbo.dmcltg
      WHERE nam = $1 AND substring(${ref}::text, 6, 3) ~ '^[0-9]{3}$'), 0) AS previous,
      (SELECT count(*)::integer FROM pg_temp.k020425_selected WHERE btrim(coalesce(stt_rec::text,'')) = '') AS needed,
      coalesce((SELECT nullif(left(value::text,1),'') FROM dbo.options WHERE rtrim(name)::citext='M_WS_ID' LIMIT 1), 'A') AS workstation`, [year]);
  const { previous, needed, workstation } = sequence.rows[0];
  if (previous + needed > 999) {
    throw new BadRequestException({ code: 'VALIDATE002', message: 'Voucher sequence exhausted.', field: 'str_id', data: null });
  }
  const prefix = workstation + String(year).slice(-2).padStart(2, '0') + month;
  await tx.query(`
    WITH missing AS (
      SELECT id, row_number() OVER (ORDER BY id) AS ordinal FROM pg_temp.k020425_selected
      WHERE btrim(coalesce(stt_rec::text,'')) = ''
    )
    UPDATE pg_temp.k020425_selected s
    SET stt_rec = $1::text || lpad(($2::int + ordinal)::text, 3, '0') || 'PK8'
    FROM missing WHERE missing.id = s.id`, [prefix, previous]);
  await tx.query(`
    UPDATE dbo.dmcltg a SET ${ref} = s.stt_rec, ma_qs = $2
    FROM pg_temp.k020425_selected s WHERE a.nam = $1 AND a.id = s.id`, [year, book]);

  // The summary tables have no division column, so one voucher cannot represent multiple divisions.
  const foreignPosting = await tx.query(`
    SELECT 1 FROM dbo.ct00 p JOIN pg_temp.k020425_selected s ON p.stt_rec = s.stt_rec
    WHERE p.ma_ct = 'PK8' AND p.ma_dvcs IS DISTINCT FROM $1::citext LIMIT 1`, [unit]);
  if (foreignPosting.rows.length) throw new ConflictException({
    code: 'ACTION004', message: 'The allocation voucher already belongs to another division.', data: null,
  });

  const fiscal = await tx.query<{ finish: string; first: string }>(`
    WITH fiscal AS (
      SELECT ngay_dn + make_interval(years => $1::integer - extract(year FROM ngay_dn)::integer) AS first
      FROM dbo.dmstt WHERE ngay_dn IS NOT NULL
    )
    SELECT first::date::text,
      (first + make_interval(months => $2::int-1) + interval '1 month' - interval '1 day')::date::text AS finish FROM fiscal`, [year, period]);
  if (fiscal.rows.length !== 1) throw new Error('Accounting period is not configured');
  const { finish, first } = fiscal.rows[0];
  await tx.query(`
    DELETE FROM dbo.ct00 p USING pg_temp.k020425_selected s
    WHERE p.stt_rec = s.stt_rec AND p.ma_ct = 'PK8' AND p.ma_dvcs = $1::citext AND p.ngay_ct = $2::date`, [unit, finish]);

  await tx.query(`
    CREATE TEMP TABLE k020425_difference ON COMMIT DROP AS
    WITH movements AS (
      SELECT a.tk, ''::citext AS ma_kh, a.du_no_nt00 AS debit_fx, a.du_co_nt00 AS credit_fx,
        a.du_no00 AS debit, a.du_co00 AS credit
      FROM dbo.cdtk a JOIN pg_temp.k020425_selected s ON s.tk = a.tk AND s.tk_cn = 0
      WHERE a.nam = extract(year FROM $1::date) AND a.ma_dvcs = $2::citext
      UNION ALL
      SELECT a.tk, a.ma_kh, a.du_no_nt00, a.du_co_nt00, a.du_no00, a.du_co00
      FROM dbo.cdkh a JOIN pg_temp.k020425_selected s ON s.tk = a.tk AND s.tk_cn = 1
      WHERE a.nam = extract(year FROM $1::date) AND a.ma_dvcs = $2::citext
      UNION ALL
      SELECT a.tk, CASE WHEN s.tk_cn = 0 THEN '' ELSE a.ma_kh END, a.ps_no_nt, a.ps_co_nt, a.ps_no, a.ps_co
      FROM dbo.ct00 a JOIN pg_temp.k020425_selected s ON s.tk = a.tk
      WHERE a.ngay_ct BETWEEN $1::date AND $3::date AND a.ma_dvcs = $2::citext
    ), balances AS (
      SELECT tk, ma_kh, (sum(debit_fx) - sum(credit_fx))::dbo.udt_tien_nt AS balance_fx,
        (sum(debit) - sum(credit))::dbo.udt_tien AS balance
      FROM movements WHERE NOT (abs(debit_fx) + abs(credit_fx) = 0 AND abs(debit) + abs(credit) = 0)
      GROUP BY tk, ma_kh
    ), settings AS (
      SELECT max(value::text::int) FILTER (WHERE name = 'M_ROUND') AS money_scale,
        max(value::text::int) FILTER (WHERE name = 'M_ROUND_TY_GIA') AS rate_scale
      FROM dbo.sysvar WHERE name IN ('M_ROUND', 'M_ROUND_TY_GIA')
    ), calculated AS (
      SELECT s.id, b.ma_kh, b.balance_fx, b.balance,
        CASE WHEN rate_type = 1 THEN rate ELSE round(1 / nullif(rate, 0), rate_scale) END AS applied_rate, money_scale
      FROM balances b JOIN pg_temp.k020425_selected s ON s.tk = b.tk CROSS JOIN settings
      WHERE NOT (s.side = '1' AND b.balance < 0 OR s.side = '2' AND b.balance > 0)
    )
    SELECT id, ma_kh, balance_fx, balance, applied_rate, round(balance_fx * applied_rate, money_scale) - balance AS difference,
      row_number() OVER (PARTITION BY id ORDER BY ma_kh NULLS FIRST) AS line
    FROM calculated`, [first, unit, finish]);
  const invalid = await tx.query('SELECT 1 FROM pg_temp.k020425_difference WHERE difference IS NULL OR line > 999 LIMIT 1', []);
  if (invalid.rows.length) {
    throw new BadRequestException({ code: 'ACTION004', message: 'Invalid currency or line configuration.', data: null });
  }

  await tx.query(`
    INSERT INTO dbo.ct00 (stt_rec,ma_qs,so_ct,ma_ct,ngay_ct,ngay_lct,dien_giai,dien_giai0,nh_dk,stt_rec0,
      ps_no,ps_co,ps_no_nt,ps_co_nt,ty_gia,tk,tk_du,ma_dvcs,ma_kh,ma_nt,ma_phi,ma_px,ma_bpht,date,time,user_id,date0,time0,user_id0)
    SELECT s.stt_rec,$1,s.so_ct,'PK8',$2::date,$2::date,s.ten_bt,s.ten_bt,
      lpad(d.line::text,3,'0'),lpad(d.line::text,3,'0'),
      posting.debit,posting.credit,0,0,d.applied_rate,posting.tk,posting.tk_du,$3,d.ma_kh,
      s.ma_nt,s.ma_phi,s.ma_px,s.ma_bpht,s.date1,s.time1,s.user_id1,s.date2,s.time2,s.user_id2
    FROM pg_temp.k020425_difference d JOIN pg_temp.k020425_selected s USING (id)
    CROSS JOIN LATERAL (VALUES
      (s.tk,s.tk_cltg,greatest(d.difference,0),greatest(-d.difference,0)),
      (s.tk_cltg,s.tk,greatest(-d.difference,0),greatest(d.difference,0))
    ) posting(tk,tk_du,debit,credit)
    WHERE d.difference <> 0`, [book, finish, unit]);

  for (const table of ['dmtgntcl_1', 'dmcltgct']) {
    await tx.query(`
      DELETE FROM dbo.${table} a USING pg_temp.k020425_selected s
      WHERE a.nam = $1 AND a.ky = $2 AND a.stt_rec = s.stt_rec
        AND NOT EXISTS (SELECT 1 FROM dbo.ct00 p WHERE p.stt_rec = s.stt_rec AND p.ma_ct = 'PK8' AND p.ma_dvcs IS DISTINCT FROM $3::citext)`,
    [year, period, unit]);
  }
  await tx.query(`
    INSERT INTO dbo.dmtgntcl_1 (stt_rec,ma_nt,nam,ky,tk,ty_gia,date,time,user_id,date0,time0,user_id0,user_name,user_name0,search)
    SELECT s.stt_rec,s.ma_nt,$1,$2,s.tk,s.rate,current_date,to_char(localtime,'HH24:MI:SS'),$3,
      current_date,to_char(localtime,'HH24:MI:SS'),$3,'','',''
    FROM pg_temp.k020425_selected s WHERE EXISTS (SELECT 1 FROM pg_temp.k020425_difference d WHERE d.id = s.id)
      AND NOT EXISTS (SELECT 1 FROM dbo.dmtgntcl_1 p WHERE p.stt_rec=s.stt_rec AND p.nam=$1 AND p.ky=$2)`,
  [year, period, actor.user_id]);
  await tx.query(`
    INSERT INTO dbo.dmcltgct (nam,ky,stt_rec,tk,tk_cltg,ma_nt,ty_gia,tien_nt,tien,tien_cltg,stt)
    SELECT $1,$2,s.stt_rec,s.tk,s.tk_cltg,s.ma_nt,s.rate,d.balance_fx,d.balance,d.difference,s.stt
    FROM pg_temp.k020425_difference d JOIN pg_temp.k020425_selected s USING (id) WHERE d.difference <> 0`, [year, period]);
  await updateUserLog(tx, actor.user_name, '02.04.25', 'calculate');
  return true;
}
