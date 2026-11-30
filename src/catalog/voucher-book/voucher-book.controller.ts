import { Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { InvalidCatalogSearch } from '../shared/search-options';
import { VoucherBookRepository } from './voucher-book.repository';

type Input = Record<string, unknown>;
@ApiTags('Voucher books') @ApiHeader({ name: 'token', required: true }) @UseGuards(UserTokenGuard) @Controller('k012010')
export class VoucherBookController {
  constructor(@Inject(VoucherBookRepository) private readonly books: VoucherBookRepository, @Inject(AuthService) private readonly auth: AuthService) {}
  private input(body: Input | undefined, query: Input): Input {
    const result = { ...query, ...body };
    if (result.Ds_user_id !== undefined) result.ds_user_id = result.Ds_user_id;
    return result;
  }
  private validate(input: Input, fields: string[], write = false): object | undefined {
    for (const field of fields) {
      const value = input[field];
      if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return { code: 'VALIDATE001', message: 'The value is required.', field, data: null };
      if (typeof value !== 'string') return { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null };
      if (write && value.length > 16) return { code: 'VALIDATE002', message: 'The value is invalid.', field, max: 16, actual: value.length, data: null };
    }
    if (!write) return undefined;
    for (const field of ['ten_qs', 'ten_qs2', 'so_seri', 'ma_cts', 'ds_user_id', 'transform', 'mau_hd', 'loai_hd', 'expr1', 'expr2', 'search']) if (input[field] !== undefined && input[field] !== null && typeof input[field] !== 'string') return { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null };
    for (const field of ['so_ct', 'so_ct1', 'so_ct2', 'chkso_ct', 'append_zero']) {
      const value = input[field]; if (value === undefined || value === null || value === '') continue;
      if (!(typeof value === 'number' || (typeof value === 'string' && /^-?\d+$/.test(value))) || !Number.isInteger(Number(value)) || Number(value) < -2147483648 || Number(value) > 2147483647) return { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null };
    }
    const date = input.ngay_qs1;
    if (date !== undefined && date !== null && date !== '' && (typeof date !== 'string' || !Number.isFinite(Date.parse(date)))) return { code: 'VALIDATE002', message: 'The value is invalid.', field: 'ngay_qs1', data: null };
    if (date === '') input.ngay_qs1 = null;
    const status = input.status;
    if (status !== undefined && status !== null && status !== '' && status !== 0 && status !== 1 && status !== '0' && status !== '1') return { code: 'VALIDATE002', message: 'The value is invalid.', field: 'status', data: null };
    return undefined;
  }
  private response(data: unknown): object { return { code: 200, message: '', data }; }
  private missing(): object { return { code: 'VALIDATE003', message: 'The value is not existed.', data: null }; }

  @Put('voucher-book-list') @ApiOperation({ summary: 'Tìm quyển chứng từ' }) @ApiBody({ required: false, schema: { type: 'object', properties: { select: { type: 'string' }, search: { type: 'string' }, sort: { type: 'string' }, limit: { type: 'integer' }, skip: { type: 'integer' } } } })
  async search(@Body() body: Input | undefined, @Query() query: Input): Promise<object> {
    try { return this.response(await this.books.search(this.input(body, query))); } catch (cause) { if (cause instanceof InvalidCatalogSearch) return { code: 'SYS051', message: 'The query to DB fail.', data: null }; throw cause; }
  }
  @Get('voucher-book') @ApiOperation({ summary: 'Xem quyển chứng từ' }) @ApiQuery({ name: 'ma_qs' })
  async detail(@Query() input: Input): Promise<object> {
    const error = this.validate(input, ['ma_qs']); if (error) return error;
    const data = await this.books.detail(input.ma_qs as string); return data ? this.response(data) : { code: 'VALIDATE004', message: 'Not found.', data: null };
  }
  @Post('voucher-book') @HttpCode(200) @ApiOperation({ summary: 'Thêm quyển chứng từ' }) @ApiBody({ schema: { type: 'object', required: ['ma_qs'], properties: { ma_qs: { type: 'string', maxLength: 16 }, ten_qs: { type: 'string' }, ten_qs2: { type: 'string' }, so_seri: { type: 'string' }, so_ct: { type: 'integer' }, ma_cts: { type: 'string' }, Ds_user_id: { type: 'string' }, ngay_qs1: { type: 'string' } } } })
  async create(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const input = this.input(body, query); const error = this.validate(input, ['ma_qs'], true); if (error) return error;
    return await this.books.create(input, await this.auth.authenticatedActor(token)) ? this.response('successful') : { code: 'VALIDATE003', message: 'The value is existed.', data: null };
  }
  @Put('voucher-book') @ApiOperation({ summary: 'Sửa quyển chứng từ' }) @ApiBody({ schema: { type: 'object', required: ['ma_qs'], properties: { ma_qs: { type: 'string', maxLength: 16 }, ten_qs: { type: 'string' }, ten_qs2: { type: 'string' }, so_seri: { type: 'string' }, so_ct: { type: 'integer' }, ma_cts: { type: 'string' }, Ds_user_id: { type: 'string' }, ngay_qs1: { type: 'string' }, status: { type: 'string' } } } })
  async update(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const input = this.input(body, query); const error = this.validate(input, ['ma_qs'], true); if (error) return error;
    return await this.books.update(input, await this.auth.authenticatedActor(token)) ? this.response('successful') : this.missing();
  }
  @Delete('voucher-book') @ApiOperation({ summary: 'Xóa quyển chứng từ' }) @ApiQuery({ name: 'ma_qs' })
  async remove(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const input = this.input(body, query); const error = this.validate(input, ['ma_qs'], true); if (error) return error;
    const result = await this.books.remove(input.ma_qs as string, await this.auth.authenticatedActor(token));
    return result === 'success' ? this.response('successful') : result === 'missing' ? this.missing() : { code: 'ACTION005', message: 'Already in use, you cannot delete.', data: null };
  }
  @Put('replace-voucher-book') @ApiOperation({ summary: 'Đổi mã quyển chứng từ' }) @ApiBody({ schema: { type: 'object', required: ['old_ma_qs', 'new_ma_qs'], properties: { old_ma_qs: { type: 'string', maxLength: 16 }, new_ma_qs: { type: 'string', maxLength: 16 } } } })
  async replace(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const input = this.input(body, query); const error = this.validate(input, ['old_ma_qs', 'new_ma_qs'], true); if (error) return error;
    await this.books.replace(input.old_ma_qs as string, input.new_ma_qs as string, await this.auth.authenticatedActor(token)); return this.response('successful');
  }
  @Get('user-all') @ApiOperation({ summary: 'Lấy người dùng cho quyển chứng từ' })
  async users(): Promise<object> { return this.response({ rows: await this.books.users() }); }
  @Get('ma-cts-all') @ApiOperation({ summary: 'Lấy mã chứng từ' })
  async voucherTypes(): Promise<object> { return this.response({ rows: await this.books.voucherTypes() }); }
}
