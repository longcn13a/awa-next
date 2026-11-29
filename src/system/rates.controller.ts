import { Body, Controller, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UserTokenGuard } from '../auth/user-token.guard';
import { RatesRepository } from './rates.repository';

@ApiTags('System')
@Controller('system')
export class RatesController {
  constructor(@Inject(RatesRepository) private readonly rates: RatesRepository) {}

  @Put('get-rates')
  @UseGuards(UserTokenGuard)
  @ApiOperation({ summary: 'Lấy tỷ giá', description: 'Cần token sau đăng nhập. ma_nt có thể truyền trong body hoặc query.' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiQuery({ name: 'ma_nt', required: false, type: String, description: 'Thay cho ma_nt trong body.' })
  @ApiBody({ required: false, schema: { type: 'object', properties: { ma_nt: { type: 'string', example: 'USD' } } } })
  @ApiResponse({ status: 200, description: 'Kết quả tỷ giá hoặc lỗi nghiệp vụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async getRates(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    const { ma_nt: currency } = { ...query, ...body };
    if (currency === undefined || currency === null || (typeof currency === 'string' && !currency.trim())) {
      return { code: 'VALIDATE001', message: 'The value is required.', field: 'ma_nt', data: null };
    }
    if (typeof currency !== 'string' || currency.length > 128) {
      return { code: 'VALIDATE002', message: 'The value is invalid.', field: 'ma_nt', data: null };
    }
    return { code: 200, message: '', data: await this.rates.get(currency) };
  }
}
