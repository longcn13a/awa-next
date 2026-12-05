import { Controller, Get, Inject, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { CurrencyRepository } from './currency.repository';
import { DropdownResponseCacheInterceptor } from '../dropdown/dropdown-response-cache.interceptor';

@ApiTags('Currency')
@ApiQuery({ name: 'limit', required: false, type: Number, description: 'Mặc định 50, tối đa 100.' })
@ApiQuery({ name: 'offset', required: false, type: Number, description: 'Vị trí bắt đầu, mặc định 0, tối đa 100000.' })
@ApiQuery({ name: 'search', required: false, type: String, description: 'Tìm theo mã hoặc tên tiền tệ; tối đa 100 ký tự.' })
@Controller('k010600')
export class CurrencyDropdownController {
  constructor(@Inject(CurrencyRepository) private readonly currency: CurrencyRepository) {}

  @Get('currency')
  @UseGuards(UserTokenGuard)
  @UseInterceptors(DropdownResponseCacheInterceptor)
  @ApiOperation({ summary: 'Danh sách tiền tệ đang hoạt động' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiResponse({ status: 200, description: 'Danh sách tiền tệ hoặc lỗi nghiệp vụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async getCurrency(@Query() query: Record<string, unknown>): Promise<object> {
    const result = await this.currency.getActive(query);
    return { code: 200, message: '', data: { rows: result.rows, pagination: result.pagination } };
  }
}
