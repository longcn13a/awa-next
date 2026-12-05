import { Body, Controller, Delete, Headers, HttpCode, Inject, Injectable, Post, Put, Query, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { DatabaseService } from '../../database/database.service';
import { deletePk1Voucher, DeletePk1Request, DeletePk1Result } from './delete-pk1-voucher';
import { normalizeVoucherWrite } from './normalize-voucher-write';
import { Pk1WriteInput, Pk1WriteRejected, writePk1Voucher } from './voucher-write-workflow';
import { MenuPermissionAction, MenuPermissionService } from '../../auth/menu-permission.service';

type Input = Record<string, unknown>;
type ApiError = { code: string; message: string; data: null; field?: string };
const error = (code: string, message: string, field?: string): ApiError => ({ code, message, data: null, ...(field ? { field } : {}) });
const required = (field: string): ApiError => error('VALIDATE001', 'The value is required.', field);
const invalid = (field: string): ApiError => error('VALIDATE002', 'The value is invalid.', field);
const closed = (): ApiError => error('VALIDATE005', 'The accounting date must be after the book closing date.');
const collision = (): ApiError => error('VALIDATE006', 'Data collision.');

@Injectable()
export class K020101WriteGateway {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  async save(input: Pk1WriteInput): Promise<void> { await writePk1Voucher(this.db, input); }
  async remove(input: DeletePk1Request): Promise<DeletePk1Result> { return deletePk1Voucher(this.db, input); }
}

@ApiTags('K020101') @ApiHeader({ name: 'token', required: true }) @UseGuards(UserTokenGuard) @Controller('k020101')
export class K020101WriteController {
  constructor(@Inject(K020101WriteGateway) private readonly gateway: K020101WriteGateway, @Inject(AuthService) private readonly auth: AuthService, @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService) {}

  private async save(action: 'add' | 'edit', body: Input | undefined, query: Input, token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, '02.01.01', action);
    const parsed = normalizeVoucherWrite(action, { ...query, ...body }, actor);
    if (!parsed.ok) {
      if (parsed.code === 'SYS030') return error('SYS030', 'There is not enough permission to access. Please login.');
      return parsed.code === 'VALIDATE001' ? required(parsed.field ?? '') : invalid(parsed.field ?? '');
    }
    try { await this.gateway.save(parsed.value); }
    catch (cause) {
      if (!(cause instanceof Pk1WriteRejected)) throw cause;
      switch (cause.message) {
        case 'Voucher date is closed': case 'Original voucher date is closed': case 'Voucher is linked to payments': return closed();
        case 'Voucher is unavailable': return collision();
        case 'Voucher number already exists': return error('VALIDATE003', 'The value is existed.');
        case 'Input invoice already exists': return action === 'add' ? error('ACTION007', 'Duplicate invoice number.') : error('ACTION008', 'Do not update so_ct successful.');
        case 'Invalid input invoice date': return invalid('DetailTax.ngay_ct0');
        case 'Invalid normalized PK1 input': return invalid('request');
        default: throw new ServiceUnavailableException('Voucher configuration unavailable');
      }
    }
    return { code: 200, message: '', data: 'successful' };
  }

  @Post('add') @HttpCode(200) @ApiOperation({ summary: 'Thêm chứng từ PK1' }) @ApiBody({ schema: { type: 'object', required: ['so_ct','ma_nt','status','ma_qs'], additionalProperties: true } })
  async add(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> { return this.save('add', body, query, token); }

  @Put('update') @ApiOperation({ summary: 'Sửa chứng từ PK1' }) @ApiBody({ schema: { type: 'object', required: ['stt_rec'], additionalProperties: true } })
  async update(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> { return this.save('edit', body, query, token); }

  @Delete('delete') @ApiOperation({ summary: 'Xóa chứng từ PK1' })
  async remove(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, '02.01.01', 'delete');
    const input = { ...query, ...body };
    const parsed = normalizeVoucherWrite('edit', { stt_rec: input.stt_rec, ngay_ct: input.ngay_ct }, actor);
    if (!parsed.ok) {
      if (parsed.code === 'SYS030') return error('SYS030', 'There is not enough permission to access. Please login.');
      return parsed.code === 'VALIDATE001' ? required(parsed.field ?? '') : invalid(parsed.field ?? '');
    }
    const result = await this.gateway.remove({ sttRec: parsed.value.voucherId!, userName: actor.user_name, voucherDate: parsed.value.master.ngay_ct ?? null });
    if (result === 'closed' || result === 'linked') return closed();
    if (result === 'busy') return collision();
    if (result === 'not_found') return error('ACTION003', 'Do not delete successful.');
    return { code: 200, message: '', data: 'successful' };
  }
}
