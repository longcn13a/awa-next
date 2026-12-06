import { BadRequestException, Body, Controller, Headers, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { MenuPermissionAction, MenuPermissionService } from '../../auth/menu-permission.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { ClosingPeriod, K022105Repository } from './k022105.repository';

type Input = Record<string, unknown>;
const ok = (data: unknown): object => ({ code: 200, message: '', data });

function fieldError(field: string, required = false): never {
  throw new BadRequestException({ code: required ? 'VALIDATE001' : 'VALIDATE002',
    message: required ? 'The value is required.' : 'The value is invalid.', field, data: null });
}

function integer(value: unknown, field: string, min: number, max: number): number {
  if ((typeof value !== 'string' && typeof value !== 'number') ||
    !/^\d{1,4}$/.test(String(value)) || Number(value) < min || Number(value) > max) fieldError(field);
  return Number(value);
}

function text(value: unknown, field: string, max: number): string {
  if (value == null || (typeof value === 'string' && !value.trim())) fieldError(field, true);
  if (typeof value !== 'string' || value.length > max || value.includes('\0')) fieldError(field);
  return value.trim();
}

function period(input: Input): ClosingPeriod {
  const now = new Date();
  const from = integer(input.period_from ?? now.getMonth() + 1, 'period_from', 1, 12);
  const to = integer(input.period_to ?? now.getMonth() + 1, 'period_to', from, 12);
  return { year: integer(input.year ?? now.getFullYear(), 'year', 1000, 9999), from, to,
    unit: text(input.ma_dvcs, 'ma_dvcs', 64) };
}

function codes(input: Input): string[] {
  const list = [...new Set(text(input.str_stt_kc, 'str_stt_kc', 32000).split(',').map(code => code.trim()))];
  if (list.length > 500 || list.some(code => !code || code.length > 64)) fieldError('str_stt_kc');
  return list;
}

@ApiTags('K022105')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k022105')
export class K022105Controller {
  constructor(
    @Inject(K022105Repository) private readonly closings: K022105Repository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService,
  ) {}

  private async authorize(token: unknown, action: MenuPermissionAction) {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, '02.21.05', action);
    return actor;
  }

  @Put('master')
  async master(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'read');
    return ok({ rows: await this.closings.master(period({ ...query, ...body }), actor) });
  }

  @Put('detail')
  async detail(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'read');
    const input = { ...query, ...body };
    return ok({ rows: await this.closings.detail(period(input), text(input.stt_kc, 'stt_kc', 64), actor) });
  }

  @Put('check-allocation')
  async check(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'read');
    const input = { ...query, ...body };
    return ok({ calculated: await this.closings.check(period(input), codes(input), actor) });
  }

  @Put('delete-allocation')
  async delete(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.authorize(token, 'delete');
    const input = { ...query, ...body };
    return await this.closings.delete(period(input), codes(input), actor) ? ok('successful')
      : { code: 'ACTION003', message: 'Do not delete successful.', data: null };
  }
}
