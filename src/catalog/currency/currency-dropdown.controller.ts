import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { CurrencyRepository } from './currency.repository';

@ApiTags('Currency')
@Controller('k010600')
export class CurrencyDropdownController {
  constructor(@Inject(CurrencyRepository) private readonly currency: CurrencyRepository) {}

  @Get('currency')
  @UseGuards(UserTokenGuard)
  @ApiOperation({ summary: 'Danh sách tiền tệ đang hoạt động' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiResponse({ status: 200, description: 'Danh sách tiền tệ hoặc lỗi nghiệp vụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async getCurrency(): Promise<object> {
    return { code: 200, message: '', data: { rows: await this.currency.getActive() } };
  }
}
