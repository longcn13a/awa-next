import { Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { AuthService } from '../../auth/auth.service';
import { CurrencyRepository, editable } from './currency.repository';
import { InvalidCatalogSearch } from '../shared/search-options';

@ApiTags('Currency')
@Controller('k012050')
export class CurrencyController {
  constructor(@Inject(CurrencyRepository) private readonly currency: CurrencyRepository, @Inject(AuthService) private readonly auth: AuthService) {}

  private validate(input: Record<string, unknown>, checkFields = false): object | undefined {
    const value = input.ma_nt;
    if (value === undefined || value === null || value === '') return { code: 'VALIDATE001', message: 'The value is required.', field: 'ma_nt', data: null };
    if (typeof value !== 'string' || !value.trim() || value.length > 3) return { code: 'VALIDATE002', message: 'The value is invalid.', field: 'ma_nt', data: null };
    if (checkFields) for (const field of editable) {
      if (input[field] !== undefined && input[field] !== null && typeof input[field] !== 'string') return { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null };
    }
    return undefined;
  }

  private response(data: unknown): object { return { code: 200, message: '', data }; }
  private missing(): object { return { code: 'VALIDATE003', message: 'The value is not existed.', data: null }; }

  @Get('currency')
  @UseGuards(UserTokenGuard)
  @ApiOperation({ summary: 'Xem chi tiết tiền tệ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_nt', required: true })
  async detail(@Query() input: Record<string, unknown>): Promise<object> {
    const error = this.validate(input); if (error) return error;
    const row = await this.currency.detail(input.ma_nt as string);
    return row ? this.response(row) : { code: 'VALIDATE004', message: 'Not found.', data: null };
  }

  @Post('currency')
  @HttpCode(200)
  @UseGuards(UserTokenGuard)
  @ApiOperation({ summary: 'Thêm tiền tệ và tỷ giá ban đầu' })
  @ApiHeader({ name: 'token', required: true })
  @ApiBody({ schema: { type: 'object', required: ['ma_nt'], properties: { ma_nt: { type: 'string', maxLength: 3 }, ...Object.fromEntries(editable.filter(field => field !== 'status').map(field => [field, { type: 'string', nullable: true }])) } } })
  async create(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body }; const error = this.validate(input, true); if (error) return error;
    const actor = await this.auth.authenticatedActor(token);
    return await this.currency.create(input, actor) ? this.response('successful') : { code: 'VALIDATE003', message: 'The value is existed.', data: null };
  }

  @Put('currency')
  @UseGuards(UserTokenGuard)
  @ApiOperation({ summary: 'Cập nhật tiền tệ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiBody({ schema: { type: 'object', required: ['ma_nt'], properties: { ma_nt: { type: 'string', maxLength: 3 }, ...Object.fromEntries(editable.map(field => [field, { type: 'string', nullable: true }])) } } })
  async update(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body }; const error = this.validate(input, true); if (error) return error;
    const actor = await this.auth.authenticatedActor(token);
    return await this.currency.update(input, actor) ? this.response('successful') : this.missing();
  }

  @Delete('currency')
  @UseGuards(UserTokenGuard)
  @ApiOperation({ summary: 'Xóa tiền tệ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_nt', required: true })
  async remove(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body }; const error = this.validate(input); if (error) return error;
    const actor = await this.auth.authenticatedActor(token);
    const result = await this.currency.remove(input.ma_nt as string, actor);
    return result === 'success' ? this.response('successful') : result === 'missing' ? this.missing() : { code: 'ACTION003', message: 'Do not delete successful.', data: null };
  }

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
