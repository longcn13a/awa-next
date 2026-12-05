import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

export interface K020125CalculationInput {
  year: number;
  tk1: string;
  tk2: string;
  userName: string;
}

@Injectable()
export class K020125CalculationRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async calculate(input: K020125CalculationInput): Promise<void> {
    await this.db.transaction(async tx => {
      await tx.query('CLOSE ALL', []);
      await tx.query('SELECT tsqlcompat.rs_reset()', []);
      await tx.query(
        'CALL dbo.glsdkc($1::dbo.udt_nam, $2::citext, $3::dbo.udt_para_ma_dm, $4::dbo.udt_para_ma_dm)',
        [input.year, 'KH', input.tk1, input.tk2],
      );
      await tx.query(
        'CALL dbo.insdkc($1::dbo.udt_nam, $2::citext, NULL::refcursor)',
        [input.year, ' gia_ton <> 3 '],
      );
      await tx.query(
        'CALL dbo.updateuserlog2($1::citext, $2::citext, $3::citext)',
        [input.userName, '02.01.25', 'calculate'],
      );
      await tx.query('CLOSE ALL', []);
      await tx.query('SELECT tsqlcompat.rs_reset()', []);
    });
  }
}
