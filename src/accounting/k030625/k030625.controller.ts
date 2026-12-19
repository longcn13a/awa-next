import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { InvalidCatalogSearch } from '../../catalog/shared/search-options';
import { K030625Actor, K030625Repository } from './k030625.repository';

type Input = Record<string, unknown>;
const ok = (data: unknown): object => ({ code: 200, message: '', data });
const fail = (code: string, message: string, field?: string): never => {
  throw new BadRequestException({ code, message, data: null, ...(field ? { field } : {}) });
};

function text(value: unknown, field: string, max: number, required = false): string {
  if (value === undefined || value === null || value === '') {
    if (required) fail('VALIDATE001', 'The value is required.', field);
    return '';
  }
  if (typeof value !== 'string') {
    fail('VALIDATE002', 'The value is invalid.', field);
  }
  const raw = value as string;
  if (raw.length > max || raw.includes('\0') || (required && !raw.trim())) {
    fail('VALIDATE002', 'The value is invalid.', field);
  }
  return raw.trim();
}

function integer(value: unknown, field: string, min: number, max: number, required = false): number {
  if (value === undefined || value === null || value === '') {
    if (required) fail('VALIDATE001', 'The value is required.', field);
    fail('VALIDATE002', 'The value is invalid.', field);
  }
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^\d+$/.test(String(value))) {
    fail('VALIDATE002', 'The value is invalid.', field);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    fail('VALIDATE002', 'The value is invalid.', field);
  }
  return parsed;
}

function decimal(value: unknown, field: string): string {
  const raw = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  if (!/^-?\d{1,7}(?:\.\d{1,12})?$/.test(raw) ||
      (typeof value === 'number' && !Number.isFinite(value))) {
    fail('VALIDATE002', 'The value is invalid.', field);
  }
  return raw;
}

function sttRec(value: unknown): number {
  if ((typeof value !== 'string' && typeof value !== 'number') ||
      !/^\d+$/.test(String(value))) {
    fail('VALIDATE002', 'The value is invalid.', 'stt_rec');
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 2147483647) {
    fail('VALIDATE002', 'The value is invalid.', 'stt_rec');
  }
  return parsed;
}

@ApiTags('K030625')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k030625')
export class K030625Controller {
  constructor(
    @Inject(K030625Repository) private readonly catalog: K030625Repository,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @Get('get')
  async get(@Query() query: Input): Promise<object> {
    if (query.stt_rec === undefined || query.stt_rec === null || query.stt_rec === '') {
      fail('VALIDATE001', 'The value is required.', 'stt_rec');
    }
    const row = await this.catalog.get(sttRec(query.stt_rec));
    return row ? ok(row) : fail('VALIDATE004', 'Not found.');
  }

  @Put('search')
  async search(@Body() body: Input | undefined, @Query() query: Input): Promise<object> {
    try {
      return ok(await this.catalog.search({ ...query, ...body }));
    } catch (cause) {
      if (cause instanceof InvalidCatalogSearch) fail('VALIDATE002', 'The value is invalid.');
      throw cause;
    }
  }

  @Post('add')
  @HttpCode(200)
  async add(
    @Body() body: Input | undefined,
    @Query() query: Input,
    @Headers('token') token: unknown,
  ): Promise<object> {
    const input = { ...query, ...body };
    const maNt = text(input.ma_nt, 'ma_nt', 3, true);
    if (input.nam === undefined || input.nam === null || input.nam === '') {
      fail('VALIDATE001', 'The value is required.', 'nam');
    }
    if (input.ky === undefined || input.ky === null || input.ky === '') {
      fail('VALIDATE001', 'The value is required.', 'ky');
    }
    const nam = integer(input.nam, 'nam', 0, 9999);
    const ky = integer(input.ky, 'ky', 1, 12);
    const tyGia = input.ty_gia === undefined || input.ty_gia === null || input.ty_gia === ''
      ? '1' : decimal(input.ty_gia, 'ty_gia');
    const actor: K030625Actor = await this.auth.authenticatedActor(token);
    const result = await this.catalog.create({ ma_nt: maNt, nam, ky, ty_gia: tyGia }, actor);
    if (result === 'duplicate') fail('VALIDATE003', 'The value is existed.');
    return ok('successful');
  }

  @Put('update')
  async update(
    @Body() body: Input | undefined,
    @Query() query: Input,
    @Headers('token') token: unknown,
  ): Promise<object> {
    const input = { ...query, ...body };
    if (input.stt_rec === undefined || input.stt_rec === null || input.stt_rec === '') {
      fail('VALIDATE001', 'The value is required.', 'stt_rec');
    }
    const id = sttRec(input.stt_rec);
    const updates: Input = {};
    if (Object.hasOwn(input, 'ma_nt')) updates.ma_nt = text(input.ma_nt, 'ma_nt', 3, true);
    if (Object.hasOwn(input, 'nam')) updates.nam = integer(input.nam, 'nam', 0, 9999);
    if (Object.hasOwn(input, 'ky')) updates.ky = integer(input.ky, 'ky', 1, 12);
    if (Object.hasOwn(input, 'ty_gia')) updates.ty_gia = decimal(input.ty_gia, 'ty_gia');
    const actor: K030625Actor = await this.auth.authenticatedActor(token);
    const result = await this.catalog.update(id, updates, actor);
    if (result === 'duplicate') fail('ACTION009', 'Already in use, you cannot edit.');
    return result === 'success' ? ok('successful')
      : fail('VALIDATE004', 'Not found.');
  }

  @Delete('delete')
  async delete(
    @Body() body: Input | undefined,
    @Query() query: Input,
    @Headers('token') token: unknown,
  ): Promise<object> {
    const input = { ...query, ...body };
    if (input.stt_rec === undefined || input.stt_rec === null || input.stt_rec === '') {
      fail('VALIDATE001', 'The value is required.', 'stt_rec');
    }
    const id = sttRec(input.stt_rec);
    const actor: K030625Actor = await this.auth.authenticatedActor(token);
    const result = await this.catalog.delete(id, actor);
    return result === 'success' ? ok('successful')
      : fail('ACTION003', 'Do not delete successful.');
  }
}
