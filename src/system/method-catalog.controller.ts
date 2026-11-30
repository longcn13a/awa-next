import { Body, Controller, Get, Headers, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../auth/auth.service';
import { UserTokenGuard } from '../auth/user-token.guard';
import { InvalidCatalogSearch } from '../catalog/shared/search-options';
import { MethodCatalogRepository, MethodKind } from './method-catalog.repository';

type Input = Record<string, unknown>;
const searchBody = { type: 'object' as const, properties: { select: { type: 'string' as const }, search: { type: 'string' as const }, sort: { type: 'string' as const }, limit: { type: 'integer' as const }, skip: { type: 'integer' as const } } };
@ApiTags('Accounting methods')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller()
export class MethodCatalogController {
  constructor(@Inject(MethodCatalogRepository) private readonly methods: MethodCatalogRepository, @Inject(AuthService) private readonly auth: AuthService) {}
  private validate(kind: MethodKind, input: Input, write: boolean): object | undefined {
    const keys = kind === 'transaction' ? ['ma_ct', 'ma_gd'] : ['loai_cl'];
    for (const field of keys) {
      const value = input[field];
      if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return { code: 'VALIDATE001', message: 'The value is required.', field, data: null };
      if (typeof value !== 'string') return { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null };
      const max = field === 'ma_ct' ? 3 : field === 'ma_gd' ? 16 : 1;
      if (write && value.length > max) return { code: 'VALIDATE002', message: 'The value is invalid.', field, max, actual: value.length, data: null };
    }
    if (write) {
      const fields = kind === 'transaction' ? ['ten_gd', 'ten_gd2'] : ['ten_loai', 'ten_loai2'];
      for (const field of fields) if (input[field] !== undefined && input[field] !== null && typeof input[field] !== 'string') return { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null };
      const status = input.status;
      if (status !== undefined && status !== null && status !== '' && status !== 0 && status !== 1 && status !== '0' && status !== '1') return { code: 'VALIDATE002', message: 'The value is invalid.', field: 'status', data: null };
    }
    return undefined;
  }
  private async search(kind: MethodKind, input: Input): Promise<object> {
    try { return { code: 200, message: '', data: await this.methods.search(kind, input) }; }
    catch (cause) { if (cause instanceof InvalidCatalogSearch) return { code: 'SYS051', message: 'The query to DB fail.', data: null }; throw cause; }
  }
  private async detail(kind: MethodKind, input: Input): Promise<object> {
    const error = this.validate(kind, input, false); if (error) return error;
    const data = await this.methods.detail(kind, input);
    return data ? { code: 200, message: '', data } : { code: 'VALIDATE004', message: 'Not found.', data: null };
  }
  private async update(kind: MethodKind, input: Input, token: unknown): Promise<object> {
    const error = this.validate(kind, input, true); if (error) return error;
    const success = await this.methods.update(kind, input, await this.auth.authenticatedActor(token));
    return success ? { code: 200, message: '', data: 'successful' } : { code: 'VALIDATE003', message: 'The value is not existed.', data: null };
  }

  @Put('k010125/transaction-code-list') @ApiOperation({ summary: 'Tìm mã giao dịch' }) @ApiBody({ required: false, schema: searchBody })
  searchTransaction(@Body() body: Input | undefined, @Query() query: Input): Promise<object> { return this.search('transaction', { ...query, ...body }); }
  @Get('k010125/transaction-code') @ApiOperation({ summary: 'Xem mã giao dịch' }) @ApiQuery({ name: 'ma_ct' }) @ApiQuery({ name: 'ma_gd' })
  detailTransaction(@Query() query: Input): Promise<object> { return this.detail('transaction', query); }
  @Put('k010125/transaction-code') @ApiOperation({ summary: 'Sửa mã giao dịch' }) @ApiBody({ schema: { type: 'object', required: ['ma_ct', 'ma_gd'], properties: { ma_ct: { type: 'string' }, ma_gd: { type: 'string' }, ten_gd: { type: 'string' }, ten_gd2: { type: 'string' }, status: { type: 'string' } } } })
  updateTransaction(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> { return this.update('transaction', { ...query, ...body }, token); }

  @Put('k010129/inventory-costing-methods-list') @ApiOperation({ summary: 'Tìm phương pháp tính giá tồn kho' }) @ApiBody({ required: false, schema: searchBody })
  searchCosting(@Body() body: Input | undefined, @Query() query: Input): Promise<object> { return this.search('costing', { ...query, ...body }); }
  @Get('k010129/inventory-costing-methods') @ApiOperation({ summary: 'Xem phương pháp tính giá tồn kho' }) @ApiQuery({ name: 'loai_cl' })
  detailCosting(@Query() query: Input): Promise<object> { return this.detail('costing', query); }
  @Put('k010129/inventory-costing-methods') @ApiOperation({ summary: 'Sửa phương pháp tính giá tồn kho' }) @ApiBody({ schema: { type: 'object', required: ['loai_cl'], properties: { loai_cl: { type: 'string' }, ten_loai: { type: 'string' }, ten_loai2: { type: 'string' }, status: { type: 'string' } } } })
  updateCosting(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> { return this.update('costing', { ...query, ...body }, token); }

  @Put('k010133/foreign-currency-revaluation-list') @ApiOperation({ summary: 'Tìm phương pháp đánh giá ngoại tệ' }) @ApiBody({ required: false, schema: searchBody })
  searchRevaluation(@Body() body: Input | undefined, @Query() query: Input): Promise<object> { return this.search('revaluation', { ...query, ...body }); }
  @Get('k010133/foreign-currency-revaluation') @ApiOperation({ summary: 'Xem phương pháp đánh giá ngoại tệ' }) @ApiQuery({ name: 'loai_cl' })
  detailRevaluation(@Query() query: Input): Promise<object> { return this.detail('revaluation', query); }
  @Put('k010133/foreign-currency-revaluation') @ApiOperation({ summary: 'Sửa phương pháp đánh giá ngoại tệ' }) @ApiBody({ schema: { type: 'object', required: ['loai_cl'], properties: { loai_cl: { type: 'string' }, ten_loai: { type: 'string' }, ten_loai2: { type: 'string' }, status: { type: 'string' } } } })
  updateRevaluation(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> { return this.update('revaluation', { ...query, ...body }, token); }
}
