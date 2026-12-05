import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { DropdownPage, emptyDropdownPage, queryDropdownPage } from './dropdown-query';

const paymentNumeric = ['ma_tt','ty_gia','t_tien_nt2','t_tien2','t_thue_nt','t_thue','t_ck_nt','t_ck','t_tt_nt','t_tt','t_tt1','t_tt_nt1','t_tt_nt0','t_tt0','han_tt','t_tt_qd0','t_tt_qd','tat_toan','tt_nt','tt','tt_qd','tt_cn','sl_sp','ty_gia_dg','tien_cl_no','tien_cl_co','sl_s1','sl_s2','ty_giaf','thue_suat','tien_hd0','tien_hd','tien_dt0','tien_dt','tien_cl'];
const allocationQueries: Record<number, string> = {
  1: 'SELECT ma_bpht AS ma, ten_bpht AS ten, ten_bpht2 AS ten2 FROM dbo.v_dmbpht WHERE status = \'1\'',
  2: 'SELECT ma_vv AS ma, ten_vv AS ten, ten_vv2 AS ten2 FROM dbo.v_dmvv WHERE su_dung = 1',
  3: 'SELECT ma_phi AS ma, ten_phi AS ten, ten_phi2 AS ten2 FROM dbo.v_dmphi',
  4: 'SELECT ma_td AS ma, ten_td AS ten, ten_td2 AS ten2 FROM dbo.v_dmtd WHERE status = 1',
  5: 'SELECT ma_td AS ma, ten_td AS ten, ten_td2 AS ten2 FROM dbo.v_dmtd2 WHERE status = 1',
  6: 'SELECT ma_td AS ma, ten_td AS ten, ten_td2 AS ten2 FROM dbo.v_dmtd3 WHERE status = 1',
};
// inlist2 treats list entries as LIKE prefixes; empty inputs and blank lists differ.
const allocationUnitFilter = ` AND CASE WHEN $1::citext = '' OR ma_dvcs IS NULL OR ma_dvcs::citext = '' THEN true
  WHEN btrim(ma_dvcs::text) = '' THEN false ELSE EXISTS (
    SELECT 1 FROM unnest(string_to_array(btrim(ma_dvcs::text), ',')) AS item(value)
    WHERE lower(btrim($1::text)) LIKE lower(btrim(item.value) || '%')) END`;

@Injectable()
export class ProceduralDropdownRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async get(kind: 'payment' | 'allocation', query: Record<string, unknown>): Promise<DropdownPage<Record<string, unknown>>> {
    const read = (name: string): string => {
      const value = query[name];
      if (value === undefined) return '';
      if (typeof value !== 'string' || value.length > 256) throw new BadRequestException(`Invalid ${name}`);
      return value;
    };
    const unit = read('ma_dvcs');
    if (kind === 'allocation') {
      const type = read('doi_tuong');
      const branch = await this.database.query<{ branch: number | null }>(
        `SELECT CASE WHEN COALESCE(NULLIF(btrim($1::text), '')::numeric, 0) BETWEEN 1 AND 6
          AND COALESCE(NULLIF(btrim($1::text), '')::numeric, 0) = trunc(COALESCE(NULLIF(btrim($1::text), '')::numeric, 0))
          THEN COALESCE(NULLIF(btrim($1::text), '')::numeric, 0)::integer END AS branch`, [type]);
      const selected = branch.rows[0]?.branch;
      if (!selected) return emptyDropdownPage(query);
      const filter = selected <= 2 ? allocationUnitFilter : '';
      return queryDropdownPage(this.database, allocationQueries[selected] + filter, selected <= 2 ? [unit] : [], query,
        { columns: ['ma', 'ten', 'ten2'], searchColumns: ['ma', 'ten', 'ten2'], orderBy: ['ma'] });
    }
    const values = [read('stt_rec'), read('ma_kh'), unit, read('ma_nt')];
    // Validate all four domains, including the currency which the source routine does not use.
    await this.database.query('SELECT $1::dbo.udt_para_ma_dm, $2::dbo.udt_para_ma_dm, $3::dbo.udt_para_ma_dm, $4::dbo.udt_para_ma_dm', values);
    const result = await queryDropdownPage(this.database, `WITH invoice_base AS MATERIALIZED (
      SELECT i AS invoice, i.ngay_ct + (COALESCE(i.han_tt, 0)::numeric || ' DAY')::interval AS ngay_dh
      FROM dbo.cttt20 AS i
      WHERE i.ma_ct LIKE 'HD%' AND i.ma_kh = $2::dbo.udt_para_ma_dm AND i.ma_tt = 0
    ), paid AS (
      SELECT stt_rec_tt, SUM(tien_dt) AS tien_dt FROM dbo.cttt20
      WHERE ma_tt = 1 AND stt_rec NOT LIKE $1::dbo.udt_para_ma_dm
        AND EXISTS (SELECT 1 FROM invoice_base AS h WHERE (h.invoice).stt_rec = cttt20.stt_rec_tt::citext)
      GROUP BY stt_rec_tt
    ), invoices AS MATERIALIZED (
      SELECT i.invoice, i.ngay_dh, COALESCE(p.tien_dt, 0)::dbo.udt_tien_nt AS paid_amount
      FROM invoice_base AS i LEFT JOIN paid AS p ON (i.invoice).stt_rec = p.stt_rec_tt
    )
    SELECT (jsonb_populate_record(invoice, jsonb_build_object('tien_dt', paid_amount))).*,
      ngay_dh,
      (invoice).tien_hd - paid_amount AS tien_cl
    FROM invoices
    WHERE (paid_amount >= (invoice).tien_hd) IS NOT TRUE
      AND (COALESCE((SELECT lower(value::text) = '0' FROM dbo.options WHERE rtrim(name)::citext = 'M_PB_DVCS_CK' LIMIT 1), false)
        OR (invoice).ma_dvcs LIKE $3::dbo.udt_para_ma_dm)`, values.slice(0, 3), query,
    { columns: ['stt_rec', 'ma_ct', 'ngay_ct', 'so_ct', 'so_ct0', 'ma_kh', 'ten_kh', 'ma_nt', 'ma_dvcs', 'tien_hd', 'tien_dt', 'ngay_dh', 'tien_cl'], searchColumns: ['so_ct', 'so_ct0', 'ma_kh', 'ten_kh'], orderBy: ['ngay_ct', 'so_ct', 'stt_rec'] });
    return { ...result, rows: result.rows.map(row => {
      const copy = { ...row };
      for (const field of paymentNumeric) if (typeof copy[field] === 'string') copy[field] = Number(copy[field]);
      return copy;
    }) };
  }
}
