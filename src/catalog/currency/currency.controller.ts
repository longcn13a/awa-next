import { Body, Controller, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { CurrencyRepository } from './currency.repository';
import { InvalidCatalogSearch } from '../shared/search-options';

@ApiTags('Currency')
@Controller('k012050')
export class CurrencyController {
  constructor(@Inject(CurrencyRepository) private readonly currency: CurrencyRepository) {}

  @Put('currency-list')
  @UseGuards(UserTokenGuard)
  @ApiOperation({ summary: 'Tìm danh mục tiền tệ', description: 'Cần token đăng nhập. select và sort chỉ chấp nhận các cột được phép; limit tối đa 1000.' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiBody({ required: false, schema: { type: 'object', properties: { select: { type: 'string', example: 'ma_nt,ten_nt' }, search: { type: 'string', example: '' }, limit: { type: 'integer', example: 10 }, skip: { type: 'integer', example: 0 }, sort: { type: 'string', example: 'ten_nt ASC' } } } })
  @ApiResponse({ status: 200, description: 'Tổng số và danh sách hoặc lỗi nghiệp vụ tương thích.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async search(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    try {
      const result = await this.currency.search({ ...query, ...body });
      return { code: 200, message: '', data: result };
    } catch (cause) {
      if (cause instanceof InvalidCatalogSearch) return { code: 'SYS051', message: 'The query to DB fail.', data: null };
      throw cause;
    }
  }
}
