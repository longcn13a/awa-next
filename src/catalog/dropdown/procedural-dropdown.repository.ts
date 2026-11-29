import { BadRequestException, ForbiddenException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

const paymentNumeric = ['ma_tt','ty_gia','t_tien_nt2','t_tien2','t_thue_nt','t_thue','t_ck_nt','t_ck','t_tt_nt','t_tt','t_tt1','t_tt_nt1','t_tt_nt0','t_tt0','han_tt','t_tt_qd0','t_tt_qd','tat_toan','tt_nt','tt','tt_qd','tt_cn','sl_sp','ty_gia_dg','tien_cl_no','tien_cl_co','sl_s1','sl_s2','ty_giaf','thue_suat','tien_hd0','tien_hd','tien_dt0','tien_dt','tien_cl'];

@Injectable()
export class ProceduralDropdownRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async get(kind: 'payment' | 'allocation', query: Record<string, unknown>, scope: { admin: boolean; units: string[] }): Promise<Record<string, unknown>[]> {
    const read = (name: string): string => {
      const value = query[name];
      if (value === undefined) return '';
      if (typeof value !== 'string' || value.length > 256) throw new BadRequestException(`Invalid ${name}`);
      return value;
    };
    const unit = read('ma_dvcs');
    if (!scope.admin && (!unit || !scope.units.some(item => item.toLowerCase() === unit.trim().toLowerCase()))) throw new ForbiddenException('Access denied');
    const values = kind === 'payment' ? [read('stt_rec'), read('ma_kh'), unit, read('ma_nt')] : [read('doi_tuong'), unit];
    const rollback = new Error('Read-only dropdown cleanup');
    let rows: Record<string, unknown>[] | undefined;
    try {
      await this.database.transaction(async tx => {
        const call = kind === 'payment' ? 'CALL dbo."CACTPT1-InitTt"($1, $2, $3, $4)' : 'CALL dbo.dmdtpbck($1, $2)';
        const result = await tx.query<Record<string, unknown>>(call, values);
        const metadata = result.rows[0];
        if (!metadata) throw new ServiceUnavailableException('Database unavailable');
        const names = (kind === 'payment' ? ['p_refcur'] : ['p_refcur','p_refcur_2','p_refcur_3','p_refcur_4','p_refcur_5','p_refcur_6'])
          .map(name => metadata[name]).filter(value => value !== null && value !== undefined);
        if (names.length > 1 || (kind === 'payment' && names.length !== 1)) throw new ServiceUnavailableException('Database unavailable');
        if (!names.length) rows = [];
        else {
          const cursor = names[0];
          if (typeof cursor !== 'string' || !cursor || cursor.length > 128 || cursor.includes('\0')) throw new ServiceUnavailableException('Database unavailable');
          rows = (await tx.query<Record<string, unknown>>(`FETCH ALL FROM "${cursor.replace(/"/g, '""')}"`, [])).rows;
          if (kind === 'payment') rows = rows.map(row => {
            const copy = { ...row };
            for (const field of paymentNumeric) if (typeof copy[field] === 'string') copy[field] = Number(copy[field]);
            return copy;
          });
        }
        throw rollback;
      });
    } catch (cause) {
      if (cause === rollback && rows) return rows;
      throw cause;
    }
    throw new ServiceUnavailableException('Database unavailable');
  }
}
