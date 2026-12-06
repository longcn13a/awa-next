import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { MenuPermissionAction, MenuPermissionService } from '../../auth/menu-permission.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { ExchangeDifference, K020420Repository } from './k020420.repository';

type Input = Record<string, unknown>;
const menu = '02.04.20';
const ok = (data: unknown) => ({ code: 200, message: '', data });
const fail = (code: string, message: string, field?: string): never => {
  throw new BadRequestException({ code, message, data: null, ...(field ? { field } : {}) });
};

function parseIntField(value: unknown, field: string, max: number): number {
  if (value === '' || value == null) fail('VALIDATE001', 'The value is required.', field);
  if ((typeof value !== 'number' && typeof value !== 'string') || !/^\d+$/.test(String(value))
      || Number(value) > max) fail('VALIDATE002', 'The value is invalid.', field);
  return Number(value);
}

function parseText(value: unknown, field: string, max: number, required = false): string {
  if (value === '' || value == null) {
    if (required) fail('VALIDATE001', 'The value is required.', field);
    return '';
  }
  if (typeof value !== 'string' || value.length > max || value.includes('\0') || (required && value.trim() === '')) {
    return fail('VALIDATE002', 'The value is invalid.', field);
  }
  return value;
}

function voucher(input: Input, year: number): ExchangeDifference {
  return {
    year, ordinal: parseIntField(input.stt, 'stt', 2147483647),
    name: parseText(input.ten_bt, 'ten_bt', 256, true),
    account: parseText(input.tk, 'tk', 64),
    currency: parseText(input.ma_nt, 'ma_nt', 16),
    differenceAccount: parseText(input.tk_cltg, 'tk_cltg', 255),
    status: parseText(input.status == null || input.status === '' ? '1' : String(input.status), 'status', 1),
  };
}

@ApiTags('K020420')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k020420')
export class K020420Controller {
  constructor(
    @Inject(K020420Repository) private readonly repository: K020420Repository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService,
  ) {}

  private async authorize(token: unknown, action: MenuPermissionAction) {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, menu, action);
    return actor;
  }

  @Get('get')
  async get(@Query() query: Input, @Headers('token') token: unknown) {
    await this.authorize(token, 'read');
    const data = await this.repository.get(parseIntField(query.nam, 'nam', 9999), parseText(query.tk, 'tk', 64, true));
    return data ? ok(data) : fail('VALIDATE004', 'Not found.');
  }

  @Put('grid')
  async grid(@Body() body: Input, @Query() query: Input, @Headers('token') token: unknown) {
    const actor = await this.authorize(token, 'read');
    const input = { ...query, ...body };
    const year = parseIntField(input.nam ?? new Date().getFullYear(), 'nam', 9999);
    const copy = parseIntField(input.is_copy ?? 0, 'is_copy', 1) === 1;
    if (copy) await this.permissions.require(actor, menu, 'add');
    return ok({ rows: await this.repository.grid(year, copy, actor) });
  }

  @Post('add') @HttpCode(200)
  async add(@Body() body: Input, @Query() query: Input, @Headers('token') token: unknown) {
    const actor = await this.authorize(token, 'add');
    const input = { ...query, ...body };
    const data = voucher(input, parseIntField(input.nam ?? new Date().getFullYear(), 'nam', 9999));
    if (!await this.repository.add(data, actor)) return fail('K020420_E001', 'The exchange rate difference entry already exists!');
    return ok('successful');
  }

  @Put('update')
  async update(@Body() body: Input, @Query() query: Input, @Headers('token') token: unknown) {
    const actor = await this.authorize(token, 'edit');
    const input = { ...query, ...body };
    const id = parseIntField(input.id, 'id', 2147483647);
    const data = voucher(input, parseIntField(input.nam, 'nam', 9999));
    if (!await this.repository.update(id, data, actor)) return fail('ACTION002', 'Do not edit successful.');
    return ok('successful');
  }

  @Delete('delete')
  async delete(@Body() body: Input, @Query() query: Input, @Headers('token') token: unknown) {
    const actor = await this.authorize(token, 'delete');
    const input = { ...query, ...body };
    const result = await this.repository.delete(parseIntField(input.nam, 'nam', 9999), parseText(input.tk, 'tk', 64, true), actor);
    if (result === 'used') return fail('ACTION005', 'Already in use, you cannot delete.');
    if (result === 'missing') return fail('ACTION003', 'Do not delete successful.');
    return ok('successful');
  }
}
