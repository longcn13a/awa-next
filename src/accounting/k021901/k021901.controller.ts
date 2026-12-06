import { Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { MenuPermissionAction, MenuPermissionService } from '../../auth/menu-permission.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { InvalidCatalogSearch } from '../../catalog/shared/search-options';
import { accountFlags, accountTextFields, K021901Repository } from './k021901.repository';

type Input = Record<string, unknown>;
const ok = (data: unknown): object => ({ code: 200, message: '', data });
const error = (code: string, message: string, field?: string): object => ({ code, message, data: null, ...(field && { field }) });
const invalid = (field: string) => error('VALIDATE002', 'The value is invalid.', field);
const missing = () => error('VALIDATE003', 'The value is not existed.');

function validate(input: Input, write = false, add = false): object | undefined {
  for (const field of add ? ['tk0', 'ma_nt'] : ['tk0']) {
    const value = input[field];
    if (value == null || (typeof value === 'string' && !value.trim())) return error('VALIDATE001', 'The value is required.', field);
  }
  for (const field of write ? ['tk0', ...accountTextFields] : ['tk0']) {
    const value = input[field];
    if (value == null) continue;
    const max = field.startsWith('ten_') || field === 'ghi_chu' ? 512 : 64;
    if (typeof value !== 'string' || value.includes('\0') || value.length > max) return invalid(field);
  }
  if (write) {
    for (const field of [...accountFlags, 'loai_tk']) {
      const value = input[field];
      if (value == null) continue;
      if ((typeof value !== 'number' && typeof value !== 'string') || !(field === 'loai_tk' ? /^\d$/ : /^[01]$/).test(String(value))) return invalid(field);
    }
  }
  return undefined;
}

@ApiTags('K021901')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k021901')
export class K021901Controller {
  constructor(
    @Inject(K021901Repository) private readonly accounts: K021901Repository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService,
  ) {}

  private async authorize(token: unknown, action: MenuPermissionAction) {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, '02.19.01', action);
    return actor;
  }

  @Put('search')
  async search(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    await this.authorize(token, 'read');
    try {
      return ok(await this.accounts.search({ ...query, ...body }));
    } catch (cause) {
      if (cause instanceof InvalidCatalogSearch) return error('VALIDATE002', 'The value is invalid.');
      throw cause;
    }
  }

  @Get('get')
  async get(@Query() input: Input, @Headers('token') token: unknown): Promise<object> {
    await this.authorize(token, 'read');
    const issue = validate(input);
    if (issue) return issue;
    const row = await this.accounts.get(input.tk0 as string);
    return row ? ok(row) : error('VALIDATE004', 'Not found.');
  }

  @Post('add')
  @HttpCode(200)
  async create(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'add');
    const input = { ...query, ...body };
    const issue = validate(input, true, true);
    if (issue) return issue;
    const result = await this.accounts.create(input.tk0 as string, input, actor);
    if (result === 'exists') return error('VALIDATE003', 'The value is existed.');
    return result === 'success' ? ok('successful') : missing();
  }

  @Put('update')
  async update(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'edit');
    const input = { ...query, ...body };
    const issue = validate(input, true);
    if (issue) return issue;
    return await this.accounts.update(input.tk0 as string, input, actor) === 'success' ? ok('successful') : missing();
  }

  @Delete('delete')
  async delete(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'delete');
    const input = { ...query, ...body };
    const issue = validate(input);
    if (issue) return issue;
    const result = await this.accounts.delete(input.tk0 as string, actor);
    if (result === 'used') return error('ACTION005', 'Already in use, you cannot delete.');
    return result === 'success' ? ok('successful') : error('ACTION003', 'Do not delete successful.');
  }
}
