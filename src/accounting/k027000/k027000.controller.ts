import { Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { MenuPermissionAction, MenuPermissionService } from '../../auth/menu-permission.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { InvalidCatalogSearch } from '../../catalog/shared/search-options';
import { departmentFields, K027000Repository } from './k027000.repository';

type Input = Record<string, unknown>;
const ok = (data: unknown): object => ({ code: 200, message: '', data });
const error = (code: string, message: string, field?: string): object => ({ code, message, data: null, ...(field && { field }) });

function validate(input: Input, required: string[], write: boolean, add = false): object | undefined {
  for (const field of required) {
    const value = input[field];
    if (value == null || (typeof value === 'string' && !value.trim())) return error('VALIDATE001', 'The value is required.', field);
  }
  const fields = new Set([...required, ...(write ? departmentFields : [])]);
  for (const field of fields) {
    const value = input[field];
    if (value == null) continue;
    if (field === 'status' || field === 'status2') {
      const allowed = field === 'status2' ? ['0', '1', '2'] : add ? ['1', '2'] : ['0', '1'];
      if ((typeof value !== 'string' && typeof value !== 'number') || !allowed.includes(String(value))) {
        return error('VALIDATE002', 'The value is invalid.', field);
      }
    } else if (typeof value !== 'string' || value.includes('\0') || value.length > (['ten_bpht', 'ten_bpht2'].includes(field) ? 250 : 50)) {
      return error('VALIDATE002', 'The value is invalid.', field);
    }
  }
  return undefined;
}

@ApiTags('K027000')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k027000')
export class K027000Controller {
  constructor(
    @Inject(K027000Repository) private readonly departments: K027000Repository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService,
  ) {}

  private async authorize(token: unknown, action: MenuPermissionAction) {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, '02.70.00', action);
    return actor;
  }

  @Put('search')
  async search(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'read');
    try {
      return ok(await this.departments.search({ ...query, ...body }, actor));
    } catch (cause) {
      if (cause instanceof InvalidCatalogSearch) return error('VALIDATE002', 'The value is invalid.');
      throw cause;
    }
  }

  @Get('get')
  async get(@Query() input: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'read');
    const invalid = validate(input, ['ma_bpht'], false);
    if (invalid) return invalid;
    const data = await this.departments.get(input.ma_bpht as string, actor);
    return data ? ok(data) : error('VALIDATE004', 'Not found.');
  }

  @Post('add')
  @HttpCode(200)
  async create(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'add');
    const input = { ...query, ...body };
    const invalid = validate(input, ['ma_bpht', 'ten_bpht', 'ma_dvcs', 'tk_dd'], true, true);
    if (invalid) return invalid;
    const result = await this.departments.create(input.ma_bpht as string, input, actor);
    if (result === 'exists') return error('VALIDATE003', 'The value is existed.');
    if (result === 'forbidden') return error('SYS030', 'There is not enough permission to access.');
    return ok('successful');
  }

  @Put('update')
  async update(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'edit');
    const input = { ...query, ...body };
    const invalid = validate(input, ['old_ma_bpht', 'new_ma_bpht', ...(Object.hasOwn(input, 'ma_dvcs') ? ['ma_dvcs'] : [])], true);
    if (invalid) return invalid;
    if (['1', '2'].includes(String(input.status2)) && !input.tk_dd) return error('VALIDATE001', 'The value is required.', 'tk_dd');
    const result = await this.departments.update(input.old_ma_bpht as string, input.new_ma_bpht as string, input, actor);
    if (result === 'exists') return error('VALIDATE003', 'The value is existed.');
    if (result === 'used') return error('ACTION009', 'Already in use, you cannot edit.');
    if (result === 'forbidden') return error('SYS030', 'There is not enough permission to access.');
    return result === 'success' ? ok('successful') : error('ACTION002', 'Do not edit successful.');
  }

  @Delete('delete')
  async delete(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'delete');
    const input = { ...query, ...body };
    const invalid = validate(input, ['ma_bpht'], false);
    if (invalid) return invalid;
    const result = await this.departments.delete(input.ma_bpht as string, actor);
    if (result === 'used') return error('ACTION005', 'Already in use, you cannot delete.');
    return result === 'success' ? ok('successful') : error('ACTION003', 'Do not delete successful.');
  }
}
