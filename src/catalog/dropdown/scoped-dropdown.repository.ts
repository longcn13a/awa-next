import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { DropdownPage, DropdownPageSpec, emptyDropdownPage, queryDropdownPage } from './dropdown-query';

const definitions = {
  dmbpts: { table: 'v_dmbpts', filters: [] },
  dmbpcc: { table: 'v_dmbpcc', filters: [] },
  dmts0: { table: 'v_dmts0', filters: ['kieu_kh'] },
  dmcc0: { table: 'v_dmcc0', filters: [], numeric: ['nam_sx','tinh_kh','so_ky_kh','tien_cl','kieu_kh','ty_le_kh','tong_sl','loai_pb','so_luong','sl_td1','sl_td2','sl_td3','loai_tg_cc','tl_kh_nhanh','so_ky_kh0','nguyen_gia','gt_da_kh','gt_cl','gt_kh_ky','gt_da_kh0'] },
  dmlot: { table: 'v_dmlot', filters: ['status'] },
  dmlotxuat: { table: 'v_dmlotxuat', filters: ['status', 'ma_kho'], like: ['ma_vt'], fixed: 'ton13 <> 0', numeric: ['cach_xuat_lot','ton13'] },
  dmvv: { table: 'v_dmvv', filters: ['su_dung'], numeric: ['tien_nt','tien','du_kh_yn','tien0','tien_nt0','thue','thue_nt','t_so_ch','t_dt_sd','loai_vv','bac_vv','tien_dt','sl_td1','sl_td2','sl_td3','du_toan_nvl'] },
  dmkh: { table: 'v_dmkh', filters: ['status'] },
  dmvt: { table: 'v_dmvt', filters: ['status','vt_ton_kho','gia_ton','loai_vt'] },
  dmkho: { table: 'v_dmkho', filters: ['status'] },
  dmbpht: { table: 'v_dmbpht', filters: ['status'] },
  dmtd4: { table: 'v_dmtd4', filters: ['status'], numeric: ['tien','sl_th','sl_td1','sl_td2','sl_td3'] },
  dmhdm: { table: 'dmhdm', filters: ['status'], numeric: ['sl_td1','sl_td2','sl_td3','t_so_luong','t_tien_nt','t_tien','sua_tien','t_cp_nt','t_cp','ty_gia','t_tien_nt0','t_tien0','t_thue_nt','t_thue','t_tt_nt','t_tt','t_nk_nt','t_nk','t_db','t_db_nt','ty_giaf','han_tt'] },
  lsxph: { table: 'lsxph', filters: ['status'] },
  dmku: { table: 'v_dmku', filters: ['status1'], noUnit: true, numeric: ['tien0','tien_nt0','lai_suat1','lai_suat2','sl_td1','sl_td2','sl_td3','sn_vay'] },
  dmtd: { table: 'v_dmtd', filters: ['status'], noUnit: true, numeric: ['tien_nt','tien','sl_td1','sl_td2','sl_td3','du_kh_yn'] },
  dmtd2: { table: 'v_dmtd2', filters: ['status'], noUnit: true, numeric: ['tien_nt','tien','sl_td1','sl_td2','sl_td3','du_kh_yn'] },
  dmtd3: { table: 'v_dmtd3', filters: ['status'], noUnit: true, numeric: ['tien_nt','tien','sl_td1','sl_td2','sl_td3','du_kh_yn'] },
  dmtgts: { table: 'dmtgts', filters: ['loai_tg_ts'], noUnit: true, numeric: ['loai_tg_ts','sl_td1','sl_td2','sl_td3'] },
  dmmauhd30: { table: 'dmmauhd30', filters: ['status'], noUnit: true },
  dmts: { table: 'dmts', filters: [], select: 'so_the_ts, ten_ts, ten_ts2, ma_dvcs', order: 'so_the_ts' },
  dmnhtk0: { table: 'v_dmtk0', filters: [], noUnit: true },
  dmqdvt: { table: 'v_dmqddvt', filters: ['ma_vt'], noUnit: true, select: 'ma_dvt, ten_dvt, he_so_qd, ma_vt' },
  dmhdsearch: { table: 'v_dmhdsearch', filters: ['status'] },
  dmmagd: { table: 'v_dmmagd', filters: ['status','ma_gd'], contains: ['ma_ct'], noUnit: true },
  dmtk: { table: 'dmtk', filters: ['tk_cn','loai_tk'], noUnit: true, numeric: ['loai_tk','bac_tk','tk_sc','tk_cn','sl_td1','sl_td2','sl_td3','ma_vv_yn','ma_phi_yn','ma_bpht_yn','ma_px_yn','ma_ku_yn','so_lsx_yn','ma_sp_yn','ma_hdm_yn','ma_hd_yn','ma_td_yn','ma_td2_yn','ma_td3_yn'] },
  dmqs: { table: 'dmqs', filters: [] },
  dmpost: { table: 'dmpost', filters: [], noUnit: true },
  warehouseForm: { table: 'v_dmkho', filters: [], select: 'ma_kho, ten_kho, ten_kho2' },
  materialsForm: { table: 'v_dmvt', filters: [] },
} as const;
export type ScopedDropdown = keyof typeof definitions;
type Definition = { table: string; filters: readonly string[]; numeric?: readonly string[]; like?: readonly string[]; contains?: readonly string[]; fixed?: string; noUnit?: boolean; select?: string; order?: string };

const pageSpecs: Record<ScopedDropdown, DropdownPageSpec> = {
  dmbpts: { columns: ['ma_bpht', 'ten_bpht', 'ten_bpht2', 'ma_dvcs'], searchColumns: ['ma_bpht', 'ten_bpht', 'ten_bpht2'], orderBy: ['ma_bpht'] },
  dmbpcc: { columns: ['ma_bpcc', 'ten_bpcc', 'ten_bpcc2', 'ma_dvcs'], searchColumns: ['ma_bpcc', 'ten_bpcc', 'ten_bpcc2'], orderBy: ['ma_bpcc'] },
  dmts0: { columns: ['so_the_ts', 'ten_ts', 'ten_ts2', 'ma_dvcs', 'kieu_kh'], searchColumns: ['so_the_ts', 'ten_ts', 'ten_ts2'], orderBy: ['so_the_ts'] },
  dmcc0: { columns: ['ma_cc', 'ten_cc', 'ten_cc2', 'ma_dvcs'], searchColumns: ['ma_cc', 'ten_cc', 'ten_cc2'], orderBy: ['ma_cc'] },
  dmlot: { columns: ['ma_vt', 'ma_kho', 'ma_lo', 'ten_lo', 'status'], searchColumns: ['ma_vt', 'ma_kho', 'ma_lo', 'ten_lo'], orderBy: ['ma_vt', 'ma_kho', 'ma_lo'] },
  dmlotxuat: { columns: ['ma_vt', 'ma_kho', 'ma_lo', 'ten_lo', 'ton13', 'status'], searchColumns: ['ma_vt', 'ma_kho', 'ma_lo', 'ten_lo'], orderBy: ['ma_vt', 'ma_kho', 'ma_lo'] },
  dmvv: { columns: ['ma_vv', 'ten_vv', 'ten_vv2', 'su_dung', 'ma_dvcs'], searchColumns: ['ma_vv', 'ten_vv', 'ten_vv2'], orderBy: ['ma_vv'] },
  dmkh: { columns: ['ma_kh', 'ten_kh', 'ten_kh2', 'status', 'ma_dvcs'], searchColumns: ['ma_kh', 'ten_kh', 'ten_kh2'], orderBy: ['ma_kh'] },
  dmvt: { columns: ['ma_vt', 'ten_vt', 'ten_vt2', 'dvt', 'ma_dvt', 'status', 'vt_ton_kho', 'gia_ton', 'loai_vt', 'ma_dvcs'], searchColumns: ['ma_vt', 'ten_vt', 'ten_vt2'], orderBy: ['ma_vt'] },
  dmkho: { columns: ['ma_kho', 'ten_kho', 'ten_kho2', 'status', 'ma_dvcs'], searchColumns: ['ma_kho', 'ten_kho', 'ten_kho2'], orderBy: ['ma_kho'] },
  dmbpht: { columns: ['ma_bpht', 'ten_bpht', 'ten_bpht2', 'status', 'ma_dvcs'], searchColumns: ['ma_bpht', 'ten_bpht', 'ten_bpht2'], orderBy: ['ma_bpht'] },
  dmtd4: { columns: ['ma_td', 'ten_td', 'ten_td2', 'status', 'ma_dvcs'], searchColumns: ['ma_td', 'ten_td', 'ten_td2'], orderBy: ['ma_td'] },
  dmhdm: { columns: ['ma_hd', 'ten_hd', 'ten_hd2', 'status', 'ma_dvcs'], searchColumns: ['ma_hd', 'ten_hd', 'ten_hd2'], orderBy: ['ma_hd'] },
  lsxph: { columns: ['so_lsx', 'ten_lsx', 'ma_vt', 'status', 'ma_dvcs'], searchColumns: ['so_lsx', 'ten_lsx', 'ma_vt'], orderBy: ['so_lsx'] },
  dmku: { columns: ['ma_ku', 'ten_ku', 'ten_ku2', 'status1'], searchColumns: ['ma_ku', 'ten_ku', 'ten_ku2'], orderBy: ['ma_ku'] },
  dmtd: { columns: ['ma_td', 'ten_td', 'ten_td2', 'status'], searchColumns: ['ma_td', 'ten_td', 'ten_td2'], orderBy: ['ma_td'] },
  dmtd2: { columns: ['ma_td', 'ten_td', 'ten_td2', 'status'], searchColumns: ['ma_td', 'ten_td', 'ten_td2'], orderBy: ['ma_td'] },
  dmtd3: { columns: ['ma_td', 'ten_td', 'ten_td2', 'status'], searchColumns: ['ma_td', 'ten_td', 'ten_td2'], orderBy: ['ma_td'] },
  dmtgts: { columns: ['loai_tg_ts', 'ten_tg_ts', 'ten_tg_ts2'], searchColumns: ['loai_tg_ts', 'ten_tg_ts', 'ten_tg_ts2'], orderBy: ['loai_tg_ts'] },
  dmmauhd30: { columns: ['kh_mau_hd', 'ten_mau_hd', 'ten_mau_hd2', 'status'], searchColumns: ['kh_mau_hd', 'ten_mau_hd', 'ten_mau_hd2'], orderBy: ['kh_mau_hd'] },
  dmts: { columns: ['so_the_ts', 'ten_ts', 'ten_ts2', 'ma_dvcs'], searchColumns: ['so_the_ts', 'ten_ts', 'ten_ts2'], orderBy: ['so_the_ts'] },
  dmnhtk0: { columns: ['ma_nh', 'ten_nh', 'ten_nh2'], searchColumns: ['ma_nh', 'ten_nh', 'ten_nh2'], orderBy: ['ma_nh'] },
  dmqdvt: { columns: ['ma_dvt', 'ten_dvt', 'he_so_qd', 'ma_vt'], searchColumns: ['ma_dvt', 'ten_dvt', 'ma_vt'], orderBy: ['ma_vt', 'ma_dvt'] },
  dmhdsearch: { columns: ['ma_hd', 'ten_hd', 'ten_hd2', 'status', 'ma_dvcs'], searchColumns: ['ma_hd', 'ten_hd', 'ten_hd2'], orderBy: ['ma_hd'] },
  dmmagd: { columns: ['ma_gd', 'ten_gd', 'ten_gd2', 'ma_ct', 'status'], searchColumns: ['ma_gd', 'ten_gd', 'ten_gd2'], orderBy: ['ma_gd'] },
  dmtk: { columns: ['tk', 'ten_tk', 'ten_tk2', 'loai_tk', 'tk_cn', 'ma_nt'], searchColumns: ['tk', 'ten_tk', 'ten_tk2'], orderBy: ['tk'] },
  dmqs: { columns: ['ma_qs', 'ten_qs', 'ten_qs2', 'ma_cts', 'status'], searchColumns: ['ma_qs', 'ten_qs', 'ten_qs2'], orderBy: ['ma_qs'] },
  dmpost: { columns: ['ma_post', 'ten_act', 'ten_act2'], searchColumns: ['ma_post', 'ten_act', 'ten_act2'], orderBy: ['display_order', 'ma_post'] },
  warehouseForm: { columns: ['ma_kho', 'ten_kho', 'ten_kho2'], searchColumns: ['ma_kho', 'ten_kho', 'ten_kho2'], orderBy: ['ma_kho'] },
  materialsForm: { columns: ['ma_vt', 'ten_vt', 'ten_vt2', 'dvt', 'ma_dvcs'], searchColumns: ['ma_vt', 'ten_vt', 'ten_vt2'], orderBy: ['ma_vt'] },
};

@Injectable()
export class ScopedDropdownRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async get(kind: ScopedDropdown, input: Record<string, unknown>): Promise<DropdownPage<Record<string, unknown>>> {
    let spec: Definition = definitions[kind];
    const form = input.form_id;
    if (form !== undefined && (typeof form !== 'string' || form.length > 256)) throw new BadRequestException('Invalid form_id');
    const params = { ...input };
    if (kind === 'dmmagd' || kind === 'dmpost') {
      const defaults: Record<string, string> = { k080102: 'PND', k080104: 'PXD', ...(kind === 'dmpost' ? { k080107: 'PXE', k080109: 'PXV' } : {}) };
      if (!params.ma_ct && typeof form === 'string') params.ma_ct = defaults[form];
    }
    if (kind === 'dmqs') {
      const defaults: Record<string, string> = { k080102:'PND',k080104:'PXD',k080115:'PXD',k080107:'PXE',k080109:'PXV',k050140:'HDM',k050146:'PNK',k050124:'PNA',k050128:'PNC',k050133:'PNG',k050139:'PXF',k050107:'PNB',k050111:'PN1',k050112:'PN2' };
      if (!params.ma_cts && typeof form === 'string') params.ma_cts = defaults[form];
      if (form === 'k080416' && !params.ma_cts) throw new BadRequestException('ma_cts is required');
      if (params.ma_cts) spec = { table:'v_dmqs', filters:['status'], contains:['ma_cts'], noUnit:true, numeric:['so_ct','so_ct1','so_ct2','stt','sl_huy','sl_td1','sl_td2','sl_td3','from_dmqs'] };
      else spec = { table:'dmqs', filters:[], fixed:"status = '1'" };
    }
    if (kind === 'warehouseForm' || kind === 'materialsForm') {
      if (typeof params.ma_dvcs !== 'string' || !params.ma_dvcs || typeof form !== 'string' || !form) throw new BadRequestException('ma_dvcs and form_id are required');
      const warehouse: Record<string, string> = { k080116: 'ton_kho_vv = 0', k080137: 'ton_kho_vv <> 1' };
      const material: Record<string, string> = { k080116:'vt_ton_kho = 1 AND gia_ton <> 3 AND vt_ton_lot <> 1', k080137:'vt_ton_kho = 1 AND gia_ton <> 3', k080119:'vt_ton_kho = 1 AND gia_ton <> 3 AND vt_ton_lot <> 1', k080117:'vt_ton_kho = 1 AND gia_ton = 3' };
      const extra = (kind === 'warehouseForm' ? warehouse : material)[form];
      spec = { ...spec, fixed: "status = '1'" + (extra ? ` AND ${extra}` : '') };
    }
    if (kind === 'dmtk' && ['k030610','k030615','k020420'].includes(String(form))) spec = { ...spec, filters:[], fixed:"loai_tk = 1 AND ma_nt IS NOT NULL AND ma_nt <> 'VND'" };
    if (kind === 'dmhdsearch' && !['k080102','k080104','k080107','k080109'].includes(String(form))) return emptyDropdownPage(input);
    const conditions: string[] = spec.fixed ? [spec.fixed] : [];
    const values: unknown[] = [];
    for (const field of [...spec.filters, ...(spec.like ?? []), ...(spec.contains ?? []), ...(spec.noUnit ? [] : ['ma_dvcs'])]) {
      const value = params[field];
      if (value === undefined || value === '') continue;
      if (typeof value !== 'string' || value.length > 256) throw new BadRequestException(`Invalid ${field}`);
      if (kind === 'dmtk' && field === 'tk_cn' && !/^-?\d{1,9}$/.test(value)) throw new BadRequestException('Invalid tk_cn');
      values.push(kind === 'dmtk' && field === 'tk_cn' ? Number(value) : spec.contains?.includes(field) ? `%${value}%` : value);
      if (field === 'ma_dvcs') conditions.push(`EXISTS (SELECT 1 FROM unnest(string_to_array(COALESCE(ma_dvcs::text, ''), ',')) AS requested(unit) WHERE lower(trim(requested.unit)) = lower(trim($${values.length}::text)) AND trim(requested.unit) <> '')`);
      else conditions.push(`${field} ${spec.like?.includes(field) || spec.contains?.includes(field) ? 'LIKE' : '='} $${values.length}`);
    }
    if (kind === 'dmpost') {
      const maCt = params.ma_ct;
      if (maCt !== undefined && (typeof maCt !== 'string' || maCt.length > 256)) throw new BadRequestException('Invalid ma_ct');
      const where = maCt ? (values.push(`%${maCt}%`), ` WHERE ma_ct LIKE $${values.length}`) : '';
      const all = params.has_all === '1' ? "SELECT '%' AS ma_post, 'Tất cả' AS ten_act, 'All' AS ten_act2, 0 AS display_order UNION " : '';
      return queryDropdownPage(this.database, `${all}SELECT ma_post, ten_act, ten_act2, 1 AS display_order FROM dbo.dmpost${where}`, values, input, pageSpecs[kind]);
    }
    const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
    const result = await queryDropdownPage(this.database, `SELECT ${spec.select ?? '*'} FROM dbo.${spec.table}${where}`, values, input, pageSpecs[kind]);
    return { ...result, rows: result.rows.map(row => {
      const copy = { ...row };
      for (const field of spec.numeric ?? []) if (typeof copy[field] === 'string') copy[field] = Number(copy[field]);
      if (kind === 'dmlotxuat' && typeof copy.status === 'number') copy.status = String(copy.status);
      return copy;
    }) };
  }
}
