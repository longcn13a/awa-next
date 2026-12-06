import { BadRequestException, Body, Controller, Get, Headers, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { MenuPermissionService } from '../../auth/menu-permission.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { invalidAllocation } from './k020110-input';
import { AllocationKey, K020110OperationsRepository } from './k020110-operations.repository';

type Input = Record<string, unknown>;
const menu = '02.01.10';
const ok = (data: unknown) => ({ code: 200, message: '', data });

function string(value: unknown, field: string, max: number, required = false): string {
  if (value == null || value === '') {
    if (required) invalidAllocation(field, true);
    return '';
  }
  if (typeof value !== 'string' || value.includes('\0') || value.length > max) invalidAllocation(field);
  const trimmed = value.trim();
  if (required && !trimmed) invalidAllocation(field, true);
  return trimmed;
}

function integer(value: unknown, field: string, max: number): number {
  if (value == null || value === '') invalidAllocation(field, true);
  const raw = typeof value === 'number' || typeof value === 'string' ? String(value) : '';
  const parsed = Number(raw);
  if (!/^\d{1,4}$/.test(raw) || parsed < 1 || parsed > max) invalidAllocation(field);
  return parsed;
}

function period(input: Input) {
  const now = new Date();
  return { nam: integer(input.nam ?? now.getFullYear(), 'nam', 9999),
    ky: integer(input.ky ?? now.getMonth() + 1, 'ky', 12) };
}

export function deleteAllocationKeys(raw: unknown): AllocationKey[] {
  const detail = string(raw, 'Detail', 150000, true);
  let parsed: unknown;
  try { parsed = JSON.parse(detail); } catch { invalidAllocation('Detail'); }
  if (!Array.isArray(parsed) || !parsed.length || parsed.length > 999) invalidAllocation('Detail');
  return parsed.map((value: unknown, index) => {
    const path = `Detail[${index}]`;
    if (!value || typeof value !== 'object' || Array.isArray(value)) invalidAllocation(path);
    const item = value as Input;
    return {
      stt_rec_bt: string(item.stt_rec_bt, `${path}.stt_rec_bt`, 64, true),
      nam: integer(item.nam, `${path}.nam`, 9999),
      ky: integer(item.ky, `${path}.ky`, 12),
    };
  });
}

@ApiTags('K020110')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k020110')
export class K020110OperationsController {
  constructor(@Inject(K020110OperationsRepository) private readonly allocations: K020110OperationsRepository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService) {}

  @Get('get')
  async get(@Query() input: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, menu, 'read');
    return ok(await this.allocations.voucherRange(string(input.ma_qs, 'ma_qs', 64, true), integer(input.count, 'count', 999)));
  }

  @Put('check-allocation')
  async check(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, menu, 'read');
    const input = { ...query, ...body };
    const records = string(input.str_stt_rec_bt, 'str_stt_rec_bt', 64000, true).split(';')
      .map(raw => string(raw, 'str_stt_rec_bt', 64)).filter(Boolean);
    if (!records.length || records.length > 999) invalidAllocation('str_stt_rec_bt');
    return ok({ calculated: await this.allocations.alreadyCalculated(period(input), records, actor) });
  }

  @Put('grid')
  async grid(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, menu, 'read');
    const input = { ...query, ...body };
    return ok({ rows: await this.allocations.grid(period(input), string(input.ma_dvcs, 'ma_dvcs', 64), actor) });
  }

  @Put('delete-allocation')
  async delete(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, menu, 'delete');
    const input = { ...query, ...body };
    if (!await this.allocations.delete(deleteAllocationKeys(input.Detail), actor)) {
      throw new BadRequestException({ code: 'ACTION003', message: 'Do not delete successful.', data: null });
    }
    return ok('successful');
  }
}