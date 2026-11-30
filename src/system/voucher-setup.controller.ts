import { Body, Controller, Get, Headers, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../auth/auth.service';
import { UserTokenGuard } from '../auth/user-token.guard';
import { InvalidCatalogSearch } from '../catalog/shared/search-options';
import { VoucherSetupRepository } from './voucher-setup.repository';
type Input = Record<string, unknown>;
const searchSchema = { type: 'object' as const, properties: { select: { type: 'string' as const }, search: { type: 'string' as const }, sort: { type: 'string' as const }, limit: { type: 'integer' as const }, skip: { type: 'integer' as const } } };
@ApiTags('Voucher configuration') @ApiHeader({ name: 'token', required: true }) @UseGuards(UserTokenGuard) @Controller()
export class VoucherSetupController {
  constructor(@Inject(VoucherSetupRepository) private readonly vouchers: VoucherSetupRepository, @Inject(AuthService) private readonly auth: AuthService) {}
  private response(data: unknown): object { return { code: 200, message: '', data }; }
  private invalid(field: string): object { return { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null }; }
  private code(input: Input, max = false): object | undefined {
    const code = input.ma_ct;
    if (code === undefined || code === null || (typeof code === 'string' && !code.trim())) return { code: 'VALIDATE001', message: 'The value is required.', field: 'ma_ct', data: null };
    if (typeof code !== 'string' || (max && code.length > 3)) return this.invalid('ma_ct');
    return undefined;
  }
  private parseDetail(input: Input): { rows?: Input[]; error?: object } {
    if (input.Detail === undefined || input.Detail === null || input.Detail === '') return { error: { code: 'VALIDATE001', message: 'The value is required.', field: 'Detail', data: null } };
    let data: unknown = input.Detail;
    if (typeof data === 'string') { try { data = JSON.parse(data) as unknown; } catch { return { error: this.invalid('Detail') }; } }
    if (!Array.isArray(data) || !data.length || data.length > 1000 || data.some(row => !row || typeof row !== 'object' || Array.isArray(row))) return { error: this.invalid('Detail') };
    return { rows: data as Input[] };
  }
  private async search(input: Input, closing: boolean): Promise<object> {
    try { return this.response(await this.vouchers.search(input, closing)); } catch (cause) { if (cause instanceof InvalidCatalogSearch) return { code: 'SYS051', message: 'The query to DB fail.', data: null }; throw cause; }
  }
  private async related(query: Input, kind: 'optional' | 'transaction' | 'handling'): Promise<object> {
    const error = this.code(query); if (error) return error;
    return this.response({ rows: await this.vouchers.related(query.ma_ct as string, kind) });
  }
  @Put('k010101/voucher-list') @ApiOperation({ summary: 'Tìm thiết lập chứng từ' }) @ApiBody({ required: false, schema: searchSchema })
  list(@Body() body: Input | undefined, @Query() query: Input): Promise<object> { return this.search({ ...query, ...body }, false); }
  @Get('k010101/voucher') @ApiOperation({ summary: 'Xem thiết lập chứng từ' }) @ApiQuery({ name: 'ma_ct' })
  async get(@Query() query: Input): Promise<object> { const error = this.code(query); if (error) return error; const row = await this.vouchers.detail(query.ma_ct as string); return row ? this.response(row) : { code: 'VALIDATE004', message: 'Not found.', data: null }; }
  @Get('k010101/optional-information') @ApiOperation({ summary: 'Xem thông tin tùy chọn' }) @ApiQuery({ name: 'ma_ct' })
  optional(@Query() query: Input): Promise<object> { return this.related(query, 'optional'); }
  @Get('k010101/transaction-implicitly') @ApiOperation({ summary: 'Xem giao dịch ngầm định' }) @ApiQuery({ name: 'ma_ct' })
  transaction(@Query() query: Input): Promise<object> { return this.related(query, 'transaction'); }
  @Get('k010101/handling-implicitly') @ApiOperation({ summary: 'Xem xử lý ngầm định' }) @ApiQuery({ name: 'ma_ct' })
  handling(@Query() query: Input): Promise<object> { return this.related(query, 'handling'); }
  @Put('k010101/voucher') @ApiOperation({ summary: 'Sửa thiết lập chứng từ' }) @ApiBody({ schema: { type: 'object', required: ['ma_ct'], properties: { ma_ct: { type: 'string' }, ten_ct: { type: 'string' }, ma_gd: { type: 'string' }, ma_post: { type: 'string' }, m_loc_nsd: { type: 'integer' }, m_sl_ct0: { type: 'integer' }, so_dong_in: { type: 'integer' }, stt_ct_nkc: { type: 'integer' }, ngay_ks: { type: 'string' } } } })
  async update(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body }; const error = this.code(input, true); if (error) return error;
    for (const field of ['ten_ct', 'ma_gd', 'ma_post']) if (input[field] !== undefined && input[field] !== null && typeof input[field] !== 'string') return this.invalid(field);
    for (const field of ['m_loc_nsd', 'm_sl_ct0', 'so_dong_in', 'stt_ct_nkc']) if (input[field] !== undefined && input[field] !== null && !Number.isSafeInteger(Number(input[field]))) return this.invalid(field);
    if (input.ngay_ks !== undefined && input.ngay_ks !== null && (typeof input.ngay_ks !== 'string' || !Number.isFinite(Date.parse(input.ngay_ks)))) return this.invalid('ngay_ks');
    return await this.vouchers.update(input, await this.auth.authenticatedActor(token)) ? this.response('successful') : { code: 'VALIDATE003', message: 'The value is not existed.', data: null };
  }
  @Put('k010101/optional-information') @ApiOperation({ summary: 'Sửa thông tin tùy chọn chứng từ' }) @ApiBody({ schema: { type: 'object', required: ['ma_ct', 'Detail'], properties: { ma_ct: { type: 'string' }, Detail: { type: 'string', example: '[{"ma_dm":"m_ong_ba","status3":1}]' } } } })
  async updateOptional(@Body() body: Input | undefined, @Query() query: Input): Promise<object> {
    const input = { ...query, ...body }; const error = this.code(input, true); if (error) return error; const parsed = this.parseDetail(input); if (parsed.error) return parsed.error;
    for (const row of parsed.rows!) {
      if (typeof row.ma_dm !== 'string' || !row.ma_dm.trim() || row.ma_dm.length > 256) return this.invalid('ma_dm');
      if (!['status', 'status2', 'status3', 'caption', 'caption2', 'order', 'order2', 'width', 'carry'].some(field => row[field] !== undefined)) return this.invalid('Detail');
      for (const field of ['caption', 'caption2']) if (row[field] !== undefined && row[field] !== null && typeof row[field] !== 'string') return this.invalid(field);
      for (const field of ['status', 'status2', 'status3', 'order', 'order2', 'width', 'carry']) if (row[field] !== undefined && row[field] !== null && (!Number.isInteger(Number(row[field])) || Number(row[field]) < (['status', 'status2', 'status3', 'carry'].includes(field) ? 0 : -2147483648) || Number(row[field]) > (['status', 'status2', 'status3', 'carry'].includes(field) ? 255 : 2147483647))) return this.invalid(field);
    }
    await this.vouchers.updateOptional(input.ma_ct as string, parsed.rows!); return this.response('successful');
  }
  @Put('k010301/data-closing-list') @ApiOperation({ summary: 'Tìm danh sách khóa dữ liệu' }) @ApiBody({ required: false, schema: searchSchema })
  closingList(@Body() body: Input | undefined, @Query() query: Input): Promise<object> { return this.search({ ...query, ...body }, true); }
  @Put('k010301/data-closing') @ApiOperation({ summary: 'Cập nhật ngày khóa dữ liệu' }) @ApiBody({ schema: { type: 'object', required: ['Detail'], properties: { Detail: { type: 'string', example: '[{"ma_ct":"ABC","ngay_ks":"2026-01-01"}]' } } } })
  async close(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const parsed = this.parseDetail({ ...query, ...body }); if (parsed.error) return parsed.error;
    const codes = new Set<string>();
    for (const row of parsed.rows!) {
      if (this.code(row, true) || typeof row.ngay_ks !== 'string' || !Number.isFinite(Date.parse(row.ngay_ks)) || codes.has((row.ma_ct as string).toLowerCase())) return this.invalid('Detail');
      codes.add((row.ma_ct as string).toLowerCase());
    }
    return await this.vouchers.close(parsed.rows!, await this.auth.authenticatedActor(token)) ? this.response('successful') : { code: 'VALIDATE003', message: 'The value is not existed.', data: null };
  }
}
