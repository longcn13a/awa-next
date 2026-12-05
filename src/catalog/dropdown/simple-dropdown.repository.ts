import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { DropdownPage, queryDropdownPage } from './dropdown-query';

const definitions = {
  units: { sql: 'SELECT ma_dvcs, ten_dvcs, ten_dvcs2 FROM dbo.v_dmdvcs', columns: ['ma_dvcs', 'ten_dvcs', 'ten_dvcs2'], search: ['ma_dvcs', 'ten_dvcs', 'ten_dvcs2'], order: ['ma_dvcs'] },
  accounts: { sql: 'SELECT tk, ten_tk, ten_tk2 FROM dbo.v_dmtk WHERE loai_tk = 1', columns: ['tk', 'ten_tk', 'ten_tk2'], search: ['tk', 'ten_tk', 'ten_tk2'], order: ['tk'] },
  materials: { sql: 'SELECT * FROM dbo.v_dmvt', columns: ['ma_vt', 'ten_vt', 'ten_vt2', 'dvt', 'ma_dvcs'], search: ['ma_vt', 'ten_vt', 'ten_vt2'], order: ['ma_vt'] },
  materialTypes: { sql: 'SELECT loai_vt, ten, ten2 FROM dbo.v_dmloaivt', columns: ['loai_vt', 'ten', 'ten2'], search: ['loai_vt', 'ten', 'ten2'], order: ['loai_vt'] },
  pricingMethods: { sql: 'SELECT loai_cl, ten_loai, ten_loai2 FROM dbo.v_dmvtgiatk', columns: ['loai_cl', 'ten_loai', 'ten_loai2'], search: ['loai_cl', 'ten_loai', 'ten_loai2'], order: ['loai_cl'] },
  taxes: { sql: 'SELECT * FROM dbo.v_dmthue', columns: ['ma_thue', 'ten_thue', 'ten_thue2', 'thue_suat'], search: ['ma_thue', 'ten_thue', 'ten_thue2'], order: ['ma_thue'] },
  lots: { sql: "SELECT ma_kho, ten_kho, ten_kho2 FROM dbo.v_dmkho WHERE status = '1'", columns: ['ma_kho', 'ten_kho', 'ten_kho2'], search: ['ma_kho', 'ten_kho', 'ten_kho2'], order: ['ma_kho'] },
  depreciationTypes: { sql: 'SELECT * FROM dbo.dmkieukh', columns: ['ma_kh', 'ten_kh', 'ten_kh2'], search: ['ma_kh', 'ten_kh', 'ten_kh2'], order: ['ma_kh'] },
  assetGroups: { sql: 'SELECT * FROM dbo.dmnhomts', columns: ['ma_nh', 'ten_nh', 'ten_nh2'], search: ['ma_nh', 'ten_nh', 'ten_nh2'], order: ['ma_nh'] },
  assetCategories: { sql: 'SELECT * FROM dbo.dmplts', columns: ['ma_pl', 'ten_pl', 'ten_pl2'], search: ['ma_pl', 'ten_pl', 'ten_pl2'], order: ['ma_pl'] },
  departments: { sql: 'SELECT * FROM dbo.v_dmbp', columns: ['ma_bp', 'ten_bp', 'ten_bp2', 'ma_dvcs'], search: ['ma_bp', 'ten_bp', 'ten_bp2'], order: ['ma_bp'] },
  accountingMethods: { sql: 'SELECT * FROM dbo.dmcachhs', columns: ['ma_cach', 'ten_cach', 'ten_cach2'], search: ['ma_cach', 'ten_cach', 'ten_cach2'], order: ['ma_cach'] },
  allocationMethods: { sql: 'SELECT * FROM dbo.dmcachpb', columns: ['ma_cach', 'ten_cach', 'ten_cach2'], search: ['ma_cach', 'ten_cach', 'ten_cach2'], order: ['ma_cach'] },
  allocationObjects: { sql: 'SELECT * FROM dbo.dmdtpb', columns: ['ma_dt', 'ten_dt', 'ten_dt2'], search: ['ma_dt', 'ten_dt', 'ten_dt2'], order: ['ma_dt'] },
  employees: { sql: 'SELECT * FROM dbo.v_dmnv', columns: ['ma_nv', 'ten_nv', 'ten_nv2', 'ma_dvcs'], search: ['ma_nv', 'ten_nv', 'ten_nv2'], order: ['ma_nv'] },
  toolCategories: { sql: 'SELECT * FROM dbo.dmplcc', columns: ['ma_pl', 'ten_pl', 'ten_pl2'], search: ['ma_pl', 'ten_pl', 'ten_pl2'], order: ['ma_pl'] },
  allocationTypes: { sql: 'SELECT * FROM dbo.dmkieupb', columns: ['ma_kieupb', 'ten_kieupb', 'ten_kieupb2'], search: ['ma_kieupb', 'ten_kieupb', 'ten_kieupb2'], order: ['ma_kieupb'] },
  discountTerms: { sql: 'SELECT * FROM dbo.v_dmthck', columns: ['ma_thck', 'ten_thck', 'ten_thck2', 'stt', 'han_tt', 'th_ck', 'ty_le'], search: ['ma_thck', 'ten_thck', 'ten_thck2'], order: ['ma_thck'] },
  taxRates: { sql: 'SELECT * FROM dbo.v_dmthue30', columns: ['ma_thue', 'ten_thue', 'ten_thue2', 'thue_suat', 'loai_tk_co', 'loai_tk_no'], search: ['ma_thue', 'ten_thue', 'ten_thue2'], order: ['ma_thue'] },
  forms: { sql: 'SELECT * FROM dbo.v_dmms', columns: ['ma_ms', 'ten_ms', 'ten_ms2', 'hd_ck'], search: ['ma_ms', 'ten_ms', 'ten_ms2'], order: ['ma_ms'] },
  contracts: { sql: 'SELECT * FROM dbo.dmhd', columns: ['ma_hd', 'ten_hd', 'ten_hd2', 'ma_dvcs'], search: ['ma_hd', 'ten_hd', 'ten_hd2'], order: ['ma_hd'] },
  tools: { sql: 'SELECT ma_cc_me, ten_cc, ten_cc2, ma_dvcs FROM dbo.dmcc', columns: ['ma_cc_me', 'ten_cc', 'ten_cc2', 'ma_dvcs'], search: ['ma_cc_me', 'ten_cc', 'ten_cc2'], order: ['ma_cc_me'] },
} as const;

const numericFields: Partial<Record<SimpleDropdown, readonly string[]>> = {
  discountTerms: ['stt', 'han_tt', 'th_ck', 'ty_le'],
  taxRates: ['thue_suat', 'loai_tk_co', 'loai_tk_no'],
  forms: ['hd_ck'],
};

export type SimpleDropdown = keyof typeof definitions;

@Injectable()
export class SimpleDropdownRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async getUnits(input: Record<string, unknown>): Promise<DropdownPage<Record<string, unknown>>> {
    const definition = definitions.units;
    return queryDropdownPage(this.database, definition.sql, [], input, {
      columns: definition.columns, searchColumns: definition.search, orderBy: definition.order,
    });
  }

  async get(kind: SimpleDropdown, input: Record<string, unknown>): Promise<DropdownPage<Record<string, unknown>>> {
    const definition = definitions[kind];
    const result = await queryDropdownPage(
      this.database, definition.sql, [], input, {
        columns: definition.columns, searchColumns: definition.search, orderBy: definition.order,
      },
    );
    return { ...result, rows: result.rows.map(row => {
      const copy = { ...row };
      for (const field of numericFields[kind] ?? []) if (typeof copy[field] === 'string') copy[field] = Number(copy[field]);
      return copy;
    }) };
  }
}
