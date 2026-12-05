import { Body, Controller, Headers, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { MenuPermissionService } from '../../auth/menu-permission.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { K020125CalculationRepository } from './k020125-calculation.repository';

type Input = Record<string, unknown>;
type ApiError = { code: string; message: string; data: null; field?: string; max?: number; actual?: number };
type ParsedInput = { value: { year: number; tk1: string; tk2: string } } | { error: ApiError };

const error = (code: string, message: string, field?: string, details?: { max?: number; actual?: number }): ApiError => ({
  code, message, data: null, ...(field ? { field } : {}), ...details,
});
const required = (field: string): ApiError => error('VALIDATE001', 'The value is required.', field);
const invalid = (field: string): ApiError => error('VALIDATE002', 'The value is invalid.', field);

function isMissing(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

function parseInput(input: Input): ParsedInput {
  if (isMissing(input.nam2)) return { error: required('nam2') };
  if (isMissing(input.tk1)) return { error: required('tk1') };

  const yearText = typeof input.nam2 === 'number' && Number.isSafeInteger(input.nam2)
    ? String(input.nam2)
    : typeof input.nam2 === 'string' ? input.nam2 : '';
  if (yearText.length > 4) return { error: error('VALIDATE002', 'The value is invalid.', 'nam2', { max: 4, actual: yearText.length }) };
  if (!/^\d{1,4}$/.test(yearText)) return { error: invalid('nam2') };
  if (typeof input.tk1 !== 'string') return { error: invalid('tk1') };
  if (input.tk2 !== undefined && input.tk2 !== null && typeof input.tk2 !== 'string') return { error: invalid('tk2') };

  return { value: { year: Number(yearText), tk1: input.tk1, tk2: typeof input.tk2 === 'string' ? input.tk2 : '' } };
}

@ApiTags('K020125')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k020125')
export class K020125CalculateController {
  constructor(
    @Inject(K020125CalculationRepository) private readonly calculation: K020125CalculationRepository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService,
  ) {}

  @Put('calculate')
  @ApiOperation({ summary: 'Tính lại số dư đầu kỳ khách hàng' })
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      required: ['nam2', 'tk1'],
      properties: {
        nam2: { type: 'integer', minimum: 0, maximum: 9999 },
        tk1: { type: 'string' },
        tk2: { type: 'string' },
      },
    },
  })
  async calculate(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, '02.01.25', 'edit');

    const parsed = parseInput({ ...query, ...body });
    if ('error' in parsed) return parsed.error;

    await this.calculation.calculate({ ...parsed.value, userName: actor.user_name });
    return { code: 200, message: '', data: 'successful' };
  }
}
