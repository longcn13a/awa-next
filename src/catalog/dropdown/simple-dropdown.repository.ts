import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

const queries = {
  units: 'SELECT ma_dvcs, ten_dvcs, ten_dvcs2 FROM dbo.v_dmdvcs',
  accounts: 'SELECT tk, ten_tk, ten_tk2 FROM dbo.v_dmtk WHERE loai_tk = 1',
  materials: 'SELECT * FROM dbo.v_dmvt',
  materialTypes: 'SELECT loai_vt, ten, ten2 FROM dbo.v_dmloaivt',
  pricingMethods: 'SELECT loai_cl, ten_loai, ten_loai2 FROM dbo.v_dmvtgiatk',
  taxes: 'SELECT * FROM dbo.v_dmthue',
  lots: "SELECT ma_kho, ten_kho, ten_kho2 FROM dbo.v_dmkho WHERE status = '1'",
  depreciationTypes: 'SELECT * FROM dbo.dmkieukh',
  assetGroups: 'SELECT * FROM dbo.dmnhomts',
  assetCategories: 'SELECT * FROM dbo.dmplts',
  departments: 'SELECT * FROM dbo.v_dmbp',
  accountingMethods: 'SELECT * FROM dbo.dmcachhs',
  allocationMethods: 'SELECT * FROM dbo.dmcachpb',
  allocationObjects: 'SELECT * FROM dbo.dmdtpb',
  employees: 'SELECT * FROM dbo.v_dmnv',
  toolCategories: 'SELECT * FROM dbo.dmplcc',
  allocationTypes: 'SELECT * FROM dbo.dmkieupb',
  discountTerms: 'SELECT * FROM dbo.v_dmthck',
  taxRates: 'SELECT * FROM dbo.v_dmthue30',
  forms: 'SELECT * FROM dbo.v_dmms',
  contracts: 'SELECT * FROM dbo.dmhd',
  tools: 'SELECT ma_cc_me, ten_cc, ten_cc2, ma_dvcs FROM dbo.dmcc',
} as const;

const numericFields: Partial<Record<SimpleDropdown, readonly string[]>> = {
  discountTerms: ['stt', 'han_tt', 'th_ck', 'ty_le'],
  taxRates: ['thue_suat', 'loai_tk_co', 'loai_tk_no'],
  forms: ['hd_ck'],
};

export type SimpleDropdown = keyof typeof queries;

@Injectable()
export class SimpleDropdownRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async getUnits(): Promise<Record<string, unknown>[]> {
    return (await this.database.query<Record<string, unknown>>(queries.units, [])).rows;
  }

  async get(kind: SimpleDropdown): Promise<Record<string, unknown>[]> {
    const result = await this.database.query<Record<string, unknown>>(queries[kind], []);
    return result.rows.map(row => {
      const copy = { ...row };
      for (const field of numericFields[kind] ?? []) if (typeof copy[field] === 'string') copy[field] = Number(copy[field]);
      return copy;
    });
  }
}
