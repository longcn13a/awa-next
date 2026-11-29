import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class UnitOfMeasureRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async getDropdown(): Promise<Array<{ ma_dvt: string; ten_dvt: string | null; ten_dvt2: string | null }>> {
    const result = await this.database.query<{ ma_dvt: string; ten_dvt: string | null; ten_dvt2: string | null }>(
      'SELECT ma_dvt, ten_dvt, ten_dvt2 FROM dbo.v_dmdvt', [],
    );
    return result.rows;
  }
}
