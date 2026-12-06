import { BadRequestException, Body, Controller, Get, Headers, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { MenuPermissionService } from '../../auth/menu-permission.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { balanceFields, K020120Repository } from './k020120.repository';

type Input = Record<string, unknown>;
const columns = new Set(['nam', 'tk', ...balanceFields, 'date', 'time', 'user_id', 'date0', 'time0', 'user_id0',
  'status', 'ma_dvcs', 'ten_tk', 'tk_cn', 'loai_tk', 'ten_tk2', 'user_name', 'user_name0', 'ma_nt']);
const menu = '02.01.20';
const ok = (data: unknown) => ({ code: 200, message: '', data });
function fail(code: string, message: string, field?: string): never {
  throw new BadRequestException({ code, message, ...(field ? { field } : {}), data: null });
}
const missing = (field: string) => fail('VALIDATE001', 'The value is required.', field);
const invalid = (field: string) => fail('VALIDATE002', 'The value is invalid.', field);
const notFound = () => fail('VALIDATE004', 'Not found.');
const empty = (value: unknown) => value == null || value === '';
const debtError = () => fail('K020120_E001',
  'This is a debt account, you need to enter detailed debt balances for each object in the receivables and payables subsystem!');

function text(value: unknown, field: string, length = 256): string {
  if (typeof value !== 'string' || value.length > length || value.includes('\0')) return invalid(field);
  return value.trim();
}

function requiredText(input: Input, field: string): string {
  if (empty(input[field])) return missing(field);
  return text(input[field], field) || missing(field);
}

function integer(value: unknown, field: string, min: number, max: number): number {
  const raw = typeof value === 'number' || typeof value === 'string' ? String(value) : '';
  const number = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(number) || number < min || number > max) return invalid(field);
  return number;
}

function projection(value: unknown): string {
  if (empty(value) || value === '*') return 'v.*';
  return text(value, 'select').split(',').map(raw => {
    const name = raw.trim().toLowerCase();
    if (!columns.has(name)) return invalid('select');
    return `v.${name}`;
  }).join(', ');
}

function sorting(value: unknown): string {
  const fallback = 'v.ma_dvcs ASC, v.tk ASC';
  if (empty(value)) return fallback;
  const items = text(value, 'sort').split(',').map(raw => {
    const pieces = raw.trim().toLowerCase().split(/\s+/);
    const [name, order = 'asc'] = pieces;
    if (pieces.length > 2 || !columns.has(name) || !['asc', 'desc'].includes(order)) return invalid('sort');
    return `v.${name} ${order.toUpperCase()}`;
  });
  return [...items, fallback].join(', ');
}

@ApiTags('K020120')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k020120')
export class K020120Controller {
  constructor(@Inject(K020120Repository) private readonly balances: K020120Repository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService) {}

  @Get('get')
  async get(@Query() input: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, menu, 'read');
    const tk = requiredText(input, 'tk');
    const division = requiredText(input, 'ma_dvcs');
    if (empty(input.nam)) return missing('nam');
    const year = integer(input.nam, 'nam', 1, 9999);
    const result = await this.balances.get({ tk, division, year }, actor.user_id);
    return result ? ok(result) : notFound();
  }

  @Put('search')
  async search(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, menu, 'read');
    const input = { ...query, ...body };
    const result = await this.balances.search({
      year: empty(input.nam) ? undefined : integer(input.nam, 'nam', 1, 9999),
      division: empty(input.ma_dvcs) ? undefined : text(input.ma_dvcs, 'ma_dvcs'),
      search: empty(input.search) ? undefined : text(input.search, 'search'),
      select: projection(input.select),
      sort: sorting(input.sort),
      limit: empty(input.limit) ? 10 : integer(input.limit, 'limit', 1, 1000),
      skip: empty(input.skip) ? 0 : integer(input.skip, 'skip', 0, 2147483647),
    }, actor.user_id);
    return result ? ok(result) : notFound();
  }

  @Put('update')
  async update(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, menu, 'edit');
    const input = { ...query, ...body };
    const key = { tk: requiredText(input, 'tk'), division: requiredText(input, 'ma_dvcs') };
    if (empty(input.tk_cn)) return missing('tk_cn');
    if (integer(input.tk_cn, 'tk_cn', 0, 1) === 1) return debtError();
    const amounts: Partial<Record<typeof balanceFields[number], string | null>> = {};
    for (const field of balanceFields) {
      const value = input[field];
      if (value === undefined) continue;
      if (value === null) { amounts[field] = null; continue; }
      const raw = typeof value === 'number' || typeof value === 'string' ? String(value) : '';
      if (!/^[+-]?\d{1,14}(?:\.\d{1,2})?$/.test(raw)) return invalid(field);
      amounts[field] = raw;
    }
    const result = await this.balances.update(key, amounts, actor);
    if (result === 'debt') return debtError();
    return result === 'updated' ? ok('successful') : fail('ACTION002', 'Do not edit successful.');
  }
}