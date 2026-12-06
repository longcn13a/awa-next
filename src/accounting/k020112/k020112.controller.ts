import { Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { MenuPermissionService } from '../../auth/menu-permission.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { K020112Repository } from './k020112.repository';
import { amountFields, dateFields, DefinitionInput, int, integerFields, invalid, missing, parseDefinition,
  reject, requiredText, text, textFields } from './k020112-input';

const menu = '02.01.12';
const columns = new Set(['stt', 'stt_rec_bt', 'loai_pb', 'ma_bp', 'ma_ku', 'ghi_chu', 'status', 'date', 'time',
  'date0', 'time0', 'user_id', 'user_id0', 'user_name', 'user_name0', 'ten_tk00', 'ten_tk02', 'ten_tk10',
  'ten_tk12', 'ten_loai', 'ten_loai2', ...textFields, ...amountFields, ...dateFields, ...Object.keys(integerFields)]);
const ok = (data: unknown) => ({ code: 200, message: '', data });

function selectColumns(value: unknown): string {
  if (missing(value) || value === '*') return 'v.*';
  return text(value, 'select', 1024).split(',').map(raw => {
    const name = raw.trim().toLowerCase();
    return columns.has(name) ? `v.${name}` : invalid('select');
  }).join(', ');
}

function sortColumns(value: unknown): string {
  const fallback = 'v.ma_dvcs ASC, v.stt_rec_bt ASC';
  if (missing(value)) return fallback;
  const selectors = text(value, 'sort', 1024).split(',').map(raw => {
    const pieces = raw.trim().toLowerCase().split(/\s+/);
    const [name, order = 'asc'] = pieces;
    if (pieces.length > 2 || !columns.has(name) || !['asc', 'desc'].includes(order)) return invalid('sort');
    return `v.${name} ${order.toUpperCase()}`;
  });
  return [...selectors, fallback].join(', ');
}

@ApiTags('K020112')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k020112')
export class K020112Controller {
  constructor(@Inject(K020112Repository) private readonly definitions: K020112Repository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService) {}

  @Get('get')
  async get(@Query() input: DefinitionInput, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, menu, 'read');
    const result = await this.definitions.get(requiredText(input, 'stt_rec_bt'), actor);
    return result ? ok(result) : reject('VALIDATE004', 'Not found.');
  }

  @Put('search')
  async search(@Body() body: DefinitionInput | undefined, @Query() query: DefinitionInput,
    @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, menu, 'read');
    const input = { ...query, ...body };
    const now = new Date();
    return ok(await this.definitions.search({
      nam: missing(input.nam) ? now.getFullYear() : int(input.nam, 'nam', 1, 9999),
      ky: missing(input.ky) ? now.getMonth() + 1 : int(input.ky, 'ky', 0, 12),
      division: missing(input.ma_dvcs) ? undefined : text(input.ma_dvcs, 'ma_dvcs').trim(),
      keyword: missing(input.search) ? undefined : text(input.search, 'search'),
      select: selectColumns(input.select), sort: sortColumns(input.sort),
      limit: missing(input.limit) ? 10 : int(input.limit, 'limit', 1, 1000),
      offset: missing(input.skip) ? 0 : int(input.skip, 'skip', 0, 2147483647),
    }, actor));
  }

  @Post('add') @HttpCode(200)
  async add(@Body() body: DefinitionInput | undefined, @Query() query: DefinitionInput,
    @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, menu, 'add');
    const result = await this.definitions.add(parseDefinition({ ...query, ...body }, true), actor);
    if (result === 'duplicate') return reject('VALIDATE003', 'The value is existed.');
    return ok(result === 'ok' ? 'successful' : { isError: true, status: result === 'sequence' ? 0 : 1 });
  }

  @Put('update')
  async update(@Body() body: DefinitionInput | undefined, @Query() query: DefinitionInput,
    @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, menu, 'edit');
    const input = { ...query, ...body };
    const result = await this.definitions.update(requiredText(input, 'stt_rec_bt'), parseDefinition(input, false), actor);
    if (result === 'duplicate') return reject('ACTION009', 'Already in use, you cannot edit.');
    return result === 'ok' ? ok('successful') : reject('ACTION002', 'Do not edit successful.');
  }

  @Delete('delete')
  async delete(@Body() body: DefinitionInput | undefined, @Query() query: DefinitionInput,
    @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, menu, 'delete');
    const result = await this.definitions.delete(requiredText({ ...query, ...body }, 'stt_rec_bt'), actor);
    if (result === 'used') return reject('ACTION005', 'Already in use, you cannot delete.');
    return result === 'ok' ? ok('successful') : reject('ACTION003', 'Do not delete successful.');
  }
}