import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { InvalidCatalogSearch } from '../../catalog/shared/search-options';
import { K030120Actor, K030120Repository, K030120Search } from './k030120.repository';

type Input = Record<string, unknown>;
const ok = (data: unknown): object => ({ code: 200, message: '', data });
const error = (code: string, message: string, field?: string): object => ({
  code, message, data: null, ...(field ? { field } : {}),
});
const badRequest = (response: object): never => { throw new BadRequestException(response); };
const amountFields = ['du_co00', 'du_co_nt00'] as const;
const textFields = ['tk', 'ma_ku', 'ma_dvcs'] as const;

function invalid(field: string): object {
  return error('VALIDATE002', 'The value is invalid.', field);
}

function required(value: unknown, field: string): object | undefined {
  return value === undefined || value === null || (typeof value === 'string' && !value.trim())
    ? error('VALIDATE001', 'The value is required.', field)
    : undefined;
}

function identifier(value: unknown): number | object {
  const parsed = typeof value === 'number' ? value
    : typeof value === 'string' && /^-?\d+$/.test(value.trim()) ? Number(value.trim()) : NaN;
  return Number.isSafeInteger(parsed) && parsed >= -2147483648 && parsed <= 2147483647 ? parsed : invalid('stt_rec');
}

function amount(value: unknown, field: string): number | null | object {
  if (value === null) return null;
  if (typeof value === 'string' && !value.trim()) return 0;
  if (typeof value !== 'number' && typeof value !== 'string') return invalid(field);
  if (typeof value === 'string' && !/^-?\d+(\.\d+)?$/.test(value.trim())) return invalid(field);
  const parsed = Number(value);
  return Number.isFinite(parsed) && Math.abs(parsed) < 100_000_000_000_000 ? parsed : invalid(field);
}

function validateText(input: Input, fields: readonly string[], allowNull: boolean): object | undefined {
  for (const field of fields) {
    if (!Object.hasOwn(input, field)) continue;
    const value = input[field];
    if (allowNull && value === null) continue;
    if (typeof value !== 'string' || value.includes('\0')) return invalid(field);
  }
  return undefined;
}

function validateAmounts(input: Input, add: boolean): object | undefined {
  for (const field of amountFields) {
    if (!Object.hasOwn(input, field)) continue;
    const parsed = amount(input[field], field);
    if (parsed !== null && typeof parsed === 'object') return parsed;
    input[field] = parsed;
  }
  if (add) {
    for (const field of amountFields) if (input[field] === null) input[field] = 0;
  }
  return undefined;
}

function searchInput(input: Input): K030120Search {
  const result: K030120Search = {};
  for (const field of ['select', 'sort', 'search', 'limit', 'skip'] as const) {
    if (input[field] !== undefined) result[field] = input[field];
  }
  if (input.ma_dvcs !== undefined && input.ma_dvcs !== null && input.ma_dvcs !== '') {
    if (typeof input.ma_dvcs !== 'string' || input.ma_dvcs.includes('\0')) throw new InvalidCatalogSearch();
    result.ma_dvcs = input.ma_dvcs;
  }
  if (input.nam !== undefined && input.nam !== null && input.nam !== '' && input.nam !== 0) {
    const value = typeof input.nam === 'number' ? input.nam : Number(input.nam);
    if (!Number.isInteger(value) || value < 0 || value > 9999) throw new InvalidCatalogSearch();
    result.nam = value;
  }
  return result;
}

@ApiTags('K030120')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k030120')
export class K030120Controller {
  constructor(
    @Inject(K030120Repository) private readonly balances: K030120Repository,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @Get('get')
  @ApiOperation({ summary: 'Xem số dư khoản vay' })
  @ApiQuery({ name: 'stt_rec', required: true, schema: { type: 'integer' } })
  async get(@Query() input: Input): Promise<object> {
    const missing = required(input.stt_rec, 'stt_rec');
    if (missing) return badRequest(missing);
    const sttRec = identifier(input.stt_rec);
    if (typeof sttRec !== 'number') return badRequest(sttRec);
    const row = await this.balances.get(sttRec);
    return row ? ok(row) : badRequest(error('VALIDATE004', 'Not found.'));
  }

  @Put('search')
  @ApiOperation({ summary: 'Tìm số dư khoản vay' })
  @ApiBody({ required: false, schema: { type: 'object', properties: {
    select: { type: 'string', example: '*' }, search: { type: 'string', maxLength: 256 },
    ma_dvcs: { type: 'string' }, nam: { type: 'integer', minimum: 0, maximum: 9999 },
    limit: { type: 'integer', maximum: 1000 }, skip: { type: 'integer', maximum: 1000000 },
    sort: { type: 'string', example: 'ma_dvcs, tk, ma_ku ASC' },
  } } })
  async search(@Body() body: Input | undefined, @Query() query: Input): Promise<object> {
    try {
      return ok(await this.balances.search(searchInput({ ...query, ...body })));
    } catch (cause) {
      if (cause instanceof InvalidCatalogSearch) return badRequest(error('VALIDATE002', 'The value is invalid.'));
      throw cause;
    }
  }

  @Post('add')
  @HttpCode(200)
  @ApiOperation({ summary: 'Thêm số dư khoản vay' })
  @ApiBody({ schema: { type: 'object', properties: {
    tk: { type: 'string' }, ma_ku: { type: 'string' }, ma_dvcs: { type: 'string' },
    du_co00: { type: 'number' }, du_co_nt00: { type: 'number' },
  } } })
  async add(
    @Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown,
  ): Promise<object> {
    const input = { ...query, ...body };
    for (const field of textFields) {
      input[field] = typeof input[field] === 'string' ? input[field] : '';
    }
    const textIssue = validateText(input, textFields, false);
    if (textIssue) return badRequest(textIssue);
    const amountIssue = validateAmounts(input, true);
    if (amountIssue) return badRequest(amountIssue);
    const actor: K030120Actor = await this.auth.authenticatedActor(token);
    const result = await this.balances.add(input, actor);
    if (result === 'duplicate') return badRequest(error('VALIDATE003', 'The value is existed.'));
    if (result === 'period-missing') return badRequest(error('VALIDATE002', 'The value is invalid.', 'ngay_ky1'));
    return result === 'success' ? ok('successful') : badRequest(error('ACTION001', 'Do not add successful.'));
  }

  @Put('update')
  @ApiOperation({ summary: 'Cập nhật số dư khoản vay' })
  @ApiBody({ schema: { type: 'object', required: ['stt_rec'], properties: {
    stt_rec: { type: 'integer' }, tk: { type: 'string', nullable: true },
    ma_ku: { type: 'string', nullable: true }, ma_dvcs: { type: 'string', nullable: true },
    du_co00: { type: 'number', nullable: true }, du_co_nt00: { type: 'number', nullable: true },
  } } })
  async update(
    @Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown,
  ): Promise<object> {
    const input = { ...query, ...body };
    const missing = required(input.stt_rec, 'stt_rec');
    if (missing) return badRequest(missing);
    const sttRec = identifier(input.stt_rec);
    if (typeof sttRec !== 'number') return badRequest(sttRec);
    const textIssue = validateText(input, textFields, true);
    if (textIssue) return badRequest(textIssue);
    const amountIssue = validateAmounts(input, false);
    if (amountIssue) return badRequest(amountIssue);
    const actor: K030120Actor = await this.auth.authenticatedActor(token);
    const result = await this.balances.update(sttRec, input, actor);
    if (result === 'duplicate') return badRequest(error('ACTION009', 'Already in use, you cannot edit.'));
    if (result === 'period-missing') return badRequest(error('VALIDATE002', 'The value is invalid.', 'ngay_ky1'));
    return result === 'success' ? ok('successful') : badRequest(error('ACTION002', 'Do not edit successful.'));
  }

  @Delete('delete')
  @HttpCode(200)
  @ApiOperation({ summary: 'Xóa số dư khoản vay', description: 'Không áp dụng kiểm tra tham chiếu; quy tắc tham chiếu chưa được xác minh.' })
  @ApiBody({ schema: { type: 'object', required: ['stt_rec'], properties: {
    stt_rec: { type: 'integer' },
  } } })
  async delete(
    @Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown,
  ): Promise<object> {
    const input = { ...query, ...body };
    const missing = required(input.stt_rec, 'stt_rec');
    if (missing) return badRequest(missing);
    const sttRec = identifier(input.stt_rec);
    if (typeof sttRec !== 'number') return badRequest(sttRec);
    const actor: K030120Actor = await this.auth.authenticatedActor(token);
    const result = await this.balances.delete(sttRec, actor);
    if (result === 'missing') return badRequest(error('VALIDATE003', 'The value is not existed.'));
    return result === 'success' ? ok('successful') : badRequest(error('ACTION003', 'Do not delete successful.'));
  }
}
