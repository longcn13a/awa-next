import { Body, Controller, Get, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserTokenGuard } from '../auth/user-token.guard';
import { AccountingPeriodRepository, PeriodInput } from './accounting-period.repository';

@ApiTags('Accounting periods')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller()
export class AccountingPeriodController {
  constructor(@Inject(AccountingPeriodRepository) private readonly periods: AccountingPeriodRepository) {}

  private valid(input: Record<string, unknown>, requiredDate: string): { input?: PeriodInput; error?: object } {
    for (const field of ['stt_rec', requiredDate]) {
      const value = input[field];
      if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return { error: { code: 'VALIDATE001', message: 'The value is required.', field, data: null } };
    }
    const id = input.stt_rec;
    if (!((typeof id === 'number' && Number.isSafeInteger(id)) || (typeof id === 'string' && /^\d+$/.test(id) && Number.isSafeInteger(Number(id))))) return { error: { code: 'VALIDATE002', message: 'The value is invalid.', field: 'stt_rec', data: null } };
    for (const field of ['ngay_dn', 'ngay_ky1']) {
      const value = input[field];
      if (value !== undefined && value !== null && (typeof value !== 'string' || !Number.isFinite(Date.parse(value)))) return { error: { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null } };
    }
    const normalized: PeriodInput = { stt_rec: Number(id), ngay_dn: input.ngay_dn as string | null | undefined, ngay_ky1: input.ngay_ky1 as string | null | undefined };
    for (const field of ['Nam', 'Ky'] as const) {
      const value = input[field];
      if (value === undefined) continue;
      if (value === null) { normalized[field] = null; continue; }
      if (!((typeof value === 'number' && Number.isInteger(value)) || (typeof value === 'string' && /^-?\d+$/.test(value))) || !Number.isSafeInteger(Number(value)) || Number(value) < -2147483648 || Number(value) > 2147483647) return { error: { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null } };
      normalized[field] = Number(value);
    }
    return { input: normalized };
  }
  private result(rows: number): object { return rows ? { code: 200, message: '', data: { rowsAffected: rows } } : { code: 'ACTION002', message: 'Do not edit successful.', data: null }; }

  @Get('k010115/financial-year')
  @ApiOperation({ summary: 'Xem năm tài chính' })
  async getFinancialYear(): Promise<object> { return { code: 200, message: '', data: await this.periods.get() }; }

  @Put('k010115/financial-year')
  @ApiOperation({ summary: 'Cập nhật ngày đầu năm tài chính' })
  @ApiBody({ schema: { type: 'object', required: ['stt_rec', 'ngay_dn'], properties: { stt_rec: { type: 'integer' }, ngay_dn: { type: 'string', example: '2026-01-01' } } } })
  async updateFinancialYear(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    const parsed = this.valid({ ...query, ...body }, 'ngay_dn');
    if (parsed.error) return parsed.error;
    return this.result(await this.periods.updateFinancialYear(parsed.input!));
  }

  @Get('k010117/openning-period')
  @ApiOperation({ summary: 'Xem kỳ mở sổ' })
  async getOpeningPeriod(): Promise<object> { return { code: 200, message: '', data: await this.periods.get() }; }

  @Put('k010117/openning-period')
  @ApiOperation({ summary: 'Cập nhật kỳ mở sổ' })
  @ApiBody({ schema: { type: 'object', required: ['stt_rec', 'ngay_ky1'], properties: { stt_rec: { type: 'integer' }, ngay_ky1: { type: 'string', example: '2026-01-01' }, Nam: { type: 'integer' }, Ky: { type: 'integer' } } } })
  async updateOpeningPeriod(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    const parsed = this.valid({ ...query, ...body }, 'ngay_ky1');
    if (parsed.error) return parsed.error;
    return this.result(await this.periods.updateOpeningPeriod(parsed.input!));
  }
}
