import { Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { MenuPermissionAction, MenuPermissionService } from '../../auth/menu-permission.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { flags, K022101Repository, textFields } from './k022101.repository';

type Input = Record<string, unknown>;
const ok = (data: unknown): object => ({ code: 200, message: '', data });
const error = (code: string, message: string, field?: string): object => ({ code, message, data: null, ...(field && { field }) });
const invalid = (field: string) => error('VALIDATE002', 'The value is invalid.', field);
const required = (field: string) => error('VALIDATE001', 'The value is required.', field);
const blank = (value: unknown) => value == null || (typeof value === 'string' && !value.trim());

function integer(value: unknown, min: number, max: number): number | undefined {
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^\d+$/.test(String(value))) return undefined;
  const parsed = Number(value);
  return parsed >= min && parsed <= max ? parsed : undefined;
}

function validate(input: Input, add: boolean): object | undefined {
  if (add && blank(input.stt)) return required('stt');
  if (add && blank(input.ten_bt)) return required('ten_bt');
  for (const field of [...flags, 'status', 'loai_kc', 'th_kc', 'nam', 'stt']) {
    const value = input[field];
    if (value === undefined || (!add && value === null)) continue;
    const min = field === 'nam' ? 1000 : ['loai_kc', 'th_kc'].includes(field) ? 1 : 0;
    const max = field === 'nam' ? 9999 : field === 'stt' ? 999 : field === 'loai_kc' ? 4 : field === 'th_kc' ? 2 : 1;
    if (integer(value, min, max) === undefined) return invalid(field);
  }
  for (const field of textFields) {
    const value = input[field];
    if (value == null) continue;
    if (typeof value !== 'string' || value.includes('\0') || value.length > (field.startsWith('ten_') ? 512 : 64)) return invalid(field);
  }
  return undefined;
}

@ApiTags('K022101')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k022101')
export class K022101Controller {
  constructor(
    @Inject(K022101Repository) private readonly definitions: K022101Repository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService,
  ) {}

  private async authorize(token: unknown, action: MenuPermissionAction) {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, '02.21.01', action);
    return actor;
  }

  @Put('grid')
  async grid(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'read');
    const input = { ...query, ...body };
    const year = integer(input.nam ?? new Date().getFullYear(), 1000, 9999);
    if (year === undefined) return invalid('nam');
    const copy = integer(input.is_copy ?? 0, 0, 1);
    if (copy === undefined) return invalid('is_copy');
    if (copy === 1) {
      await this.permissions.require(actor, '02.21.01', 'add');
      await this.permissions.require(actor, '02.21.01', 'delete');
    }
    return ok({ rows: await this.definitions.grid(year, copy === 1, actor) });
  }

  @Get('get')
  async get(@Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    await this.authorize(token, 'read');
    const id = integer(query.stt_rec, 1, 2147483647);
    if (id === undefined) return blank(query.stt_rec) ? required('stt_rec') : invalid('stt_rec');
    const row = await this.definitions.get(id);
    return row ? ok(row) : error('VALIDATE004', 'Not found.');
  }

  @Post('add')
  @HttpCode(200)
  async add(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'add');
    const data = { ...query, ...body };
    const issue = validate(data, true);
    if (issue) return issue;
    await this.definitions.add(data, actor);
    return ok('successful');
  }

  @Put('update')
  async update(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'edit');
    const data = { ...query, ...body };
    const id = integer(data.stt_rec, 1, 2147483647);
    if (id === undefined) return blank(data.stt_rec) ? required('stt_rec') : invalid('stt_rec');
    const issue = validate(data, false);
    if (issue) return issue;
    return await this.definitions.update(id, data, actor) ? ok('successful') : error('ACTION002', 'Do not edit successful.');
  }

  @Delete('delete')
  async delete(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'delete');
    const data = { ...query, ...body };
    const id = integer(data.stt_rec, 1, 2147483647);
    if (id === undefined) return blank(data.stt_rec) ? required('stt_rec') : invalid('stt_rec');
    const result = await this.definitions.delete(id, actor);
    if (result === 'january') return error('CUSTOM001', 'Already in use on January, you cannot delete.');
    if (result === 'december') return error('CUSTOM002', 'Already in use on December, you cannot delete.');
    if (result === 'used') return error('ACTION005', 'Already in use, you cannot delete.');
    return result === 'success' ? ok('successful') : error('ACTION003', 'Do not delete successful.');
  }
}
