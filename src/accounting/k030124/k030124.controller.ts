import { BadRequestException, Body, Controller, Headers, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { K030124Actor, K030124Input, K030124Repository } from './k030124.repository';

type Input = Record<string, unknown>;
const ok = (data: unknown): object => ({ code: 200, message: '', data });
const error = (code: string, message: string, field?: string): object => ({
  code, message, data: null, ...(field ? { field } : {}),
});
const badRequest = (response: object): never => { throw new BadRequestException(response); };

function required(value: unknown, field: string): object | undefined {
  return value === undefined || value === null || (typeof value === 'string' && !value.trim())
    ? error('VALIDATE001', 'The value is required.', field)
    : undefined;
}

function yearValue(value: unknown): number | undefined {
  const parsed = typeof value === 'number' ? value
    : typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim()) ? Number(value.trim()) : NaN;
  if (!Number.isFinite(parsed)) return undefined;
  const year = Math.sign(parsed) * Math.floor(Math.abs(parsed) + 0.5);
  return year >= -9999 && year <= 9999 ? year : undefined;
}

function text(value: unknown, field: string): string | object {
  if (typeof value !== 'string' || value.includes('\0')) return error('VALIDATE002', 'The value is invalid.', field);
  return value;
}

@ApiTags('K030124')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k030124')
export class K030124Controller {
  constructor(
    @Inject(K030124Repository) private readonly balances: K030124Repository,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @Put('update')
  @ApiOperation({ summary: 'Cập nhật số dư đầu năm theo tài khoản và đơn vị' })
  @ApiBody({ schema: { type: 'object', required: ['year2', 'tk', 'ma_dvcs'], properties: {
    year2: { type: 'number', example: 2026 },
    tk: { type: 'string', example: '131' },
    ma_dvcs: { type: 'string', example: 'DV001' },
  } } })
  async update(
    @Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown,
  ): Promise<object> {
    const input = { ...query, ...body };
    for (const field of ['year2', 'tk', 'ma_dvcs']) {
      const missing = required(input[field], field);
      if (missing) return badRequest(missing);
    }
    const year2 = yearValue(input.year2);
    if (year2 === undefined) return badRequest(error('VALIDATE002', 'The value is invalid.', 'year2'));
    const tk = text(input.tk, 'tk');
    if (typeof tk !== 'string') return badRequest(tk);
    const maDvcs = text(input.ma_dvcs, 'ma_dvcs');
    if (typeof maDvcs !== 'string') return badRequest(maDvcs);

    const actor: K030124Actor = await this.auth.authenticatedActor(token);
    const request: K030124Input = { year2, tk, ma_dvcs: maDvcs };
    await this.balances.update(request, actor);
    return ok('successful');
  }
}
