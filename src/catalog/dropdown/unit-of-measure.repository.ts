import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { DropdownPage, queryDropdownPage } from './dropdown-query';

@Injectable()
export class UnitOfMeasureRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async getDropdown(input: Record<string, unknown> = {}): Promise<DropdownPage<Record<string, unknown>>> {
    return queryDropdownPage(this.database, 'SELECT ma_dvt, ten_dvt, ten_dvt2 FROM dbo.v_dmdvt', [], input,
      { columns: ['ma_dvt', 'ten_dvt', 'ten_dvt2'], searchColumns: ['ma_dvt', 'ten_dvt', 'ten_dvt2'], orderBy: ['ma_dvt'] });
  }
}
