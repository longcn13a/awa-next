import { Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { InvalidCatalogSearch } from '../shared/search-options';
import { ExchangeRateRepository, RateInput } from './exchange-rate.repository';

const schema = { type: 'object' as const, required: ['ma_nt', 'ngay_ct'], properties: { ma_nt: { type: 'string' as const, maxLength: 3 }, ngay_ct: { type: 'string' as const, example: '2026-01-01' }, ty_gia: { type: 'string' as const, example: '25000.123456' }, status: { type: 'string' as const, enum: ['0', '1'] } } };
@ApiTags('Exchange rates')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k010600')
export class ExchangeRateController {
  constructor(@Inject(ExchangeRateRepository) private readonly rates: ExchangeRateRepository, @Inject(AuthService) private readonly auth: AuthService) {}
  private response(data: unknown): object { return { code: 200, message: '', data }; }
  private validate(input: Record<string, unknown>): object | undefined {
    for (const field of ['ma_nt', 'ngay_ct']) {
      const value = input[field];
      if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return { code: 'VALIDATE001', message: 'The value is required.', field, data: null };
      if (typeof value !== 'string') return { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null };
    }
    if ((input.ma_nt as string).length > 3) return { code: 'VALIDATE002', message: 'The value is invalid.', field: 'ma_nt', max: 3, actual: (input.ma_nt as string).length, data: null };
    if (!Number.isFinite(Date.parse(input.ngay_ct as string))) return { code: 'VALIDATE002', message: 'The value is invalid.', field: 'ngay_ct', data: null };
    const status = input.status;
    if (status !== undefined && status !== null && status !== '' && status !== 0 && status !== 1 && status !== '0' && status !== '1') return { code: 'VALIDATE002', message: 'The value is invalid.', field: 'status', data: null };
    const rate = input.ty_gia;
    if (rate !== undefined && rate !== null && !((typeof rate === 'string' && /^-?\d+(\.\d+)?$/.test(rate) && rate.length <= 64) || (typeof rate === 'number' && Number.isFinite(rate)))) return { code: 'VALIDATE002', message: 'The value is invalid.', field: 'ty_gia', data: null };
    return undefined;
  }

  @Put('exchange-rate-list')
  @ApiOperation({ summary: 'Tìm danh sách tỷ giá' })
  @ApiBody({ required: false, schema: { type: 'object', properties: { select: { type: 'string' }, search: { type: 'string' }, sort: { type: 'string' }, limit: { type: 'integer' }, skip: { type: 'integer' } } } })
  async search(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    try { return this.response(await this.rates.search({ ...query, ...body })); }
    catch (cause) { if (cause instanceof InvalidCatalogSearch) return { code: 'SYS051', message: 'The query to DB fail.', data: null }; throw cause; }
  }

  @Get('exchange-rate')
  @ApiOperation({ summary: 'Xem tỷ giá theo ngày' })
  @ApiQuery({ name: 'ma_nt', required: true })
  @ApiQuery({ name: 'ngay_ct', required: true })
  async detail(@Query() input: Record<string, unknown>): Promise<object> {
    const error = this.validate(input); if (error) return error;
    const row = await this.rates.detail(input as RateInput);
    return row ? this.response(row) : { code: 'VALIDATE004', message: 'Not found.', data: null };
  }

  @Post('exchange-rate')
  @HttpCode(200)
  @ApiOperation({ summary: 'Thêm tỷ giá' })
  @ApiBody({ schema })
  async create(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body }; const error = this.validate(input); if (error) return error;
    return await this.rates.create(input as RateInput, await this.auth.authenticatedActor(token)) ? this.response('successful') : { code: 'VALIDATE003', message: 'The value is existed.', data: null };
  }

  @Put('exchange-rate')
  @ApiOperation({ summary: 'Cập nhật tỷ giá' })
  @ApiBody({ schema })
  async update(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body }; const error = this.validate(input); if (error) return error;
    return await this.rates.update(input as RateInput, await this.auth.authenticatedActor(token)) ? this.response('successful') : { code: 'VALIDATE003', message: 'The value is not existed.', data: null };
  }

  @Delete('exchange-rate')
  @ApiOperation({ summary: 'Xóa tỷ giá theo ngày' })
  @ApiQuery({ name: 'ma_nt', required: true })
  @ApiQuery({ name: 'ngay_ct', required: true })
  async remove(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    const input = { ...query, ...body }; const error = this.validate(input); if (error) return error;
    return await this.rates.remove(input as RateInput) ? this.response('successful') : { code: 'VALIDATE003', message: 'The value is not existed.', data: null };
  }
}
