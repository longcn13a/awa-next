import { Body, Controller, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { InvalidCatalogSearch } from '../shared/search-options';
import { UnitRepository } from './unit.repository';

@ApiTags('Units')
@Controller('k012051')
export class UnitController {
  constructor(@Inject(UnitRepository) private readonly units: UnitRepository) {}

  @Put('unit-list')
  @UseGuards(UserTokenGuard)
  @ApiOperation({ summary: 'Tìm danh mục đơn vị', description: 'Tạm thời người đã đăng nhập được xem tất cả đơn vị. select/sort chỉ nhận cột được phép; limit tối đa 1000.' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiBody({ required: false, schema: { type: 'object', properties: { select: { type: 'string', example: 'ma_dvcs,ten_dvcs' }, search: { type: 'string', example: '' }, limit: { type: 'integer', example: 10 }, skip: { type: 'integer', example: 0 }, sort: { type: 'string', example: 'ten_dvcs ASC' } } } })
  @ApiResponse({ status: 200, description: 'Tổng số và danh sách hoặc lỗi nghiệp vụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async search(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    try {
      return { code: 200, message: '', data: await this.units.search({ ...query, ...body }) };
    } catch (cause) {
      if (cause instanceof InvalidCatalogSearch) return { code: 'SYS051', message: 'The query to DB fail.', data: null };
      throw cause;
    }
  }
}
