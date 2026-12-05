import { Body, Controller, Get, Headers, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { MenuPermissionService } from '../../auth/menu-permission.service';
import { K020101ReadRepository } from './k020101-read.repository';

type Input = Record<string, unknown>;
@ApiTags('K020101') @ApiHeader({ name: 'token', required: true }) @UseGuards(UserTokenGuard) @Controller('k020101')
export class K020101ReadController {
  constructor(@Inject(K020101ReadRepository) private readonly vouchers: K020101ReadRepository, @Inject(AuthService) private readonly auth: AuthService, @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService) {}
  private required(input: Input): object | undefined {
    const item = input.stt_rec;
    if (item === undefined || item === null || item === '') return { code: 'VALIDATE001', message: 'The value is required.', field: 'stt_rec', data: null };
    if (typeof item !== 'string') return { code: 'VALIDATE002', message: 'The value is invalid.', field: 'stt_rec', data: null };
    return undefined;
  }
  private ok(data: unknown): object { return { code: 200, message: '', data }; }
  @Put('master') @ApiOperation({ summary: 'Danh sách chứng từ PK1' }) @ApiBody({ required: false, schema: { type: 'object', additionalProperties: true } })
  async master(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, '02.01.01', 'read');
    return this.ok({ rows: await this.vouchers.master({ ...query, ...body }, actor.user_id) });
  }
  @Put('detail') @ApiOperation({ summary: 'Chi tiết chứng từ PK1' }) @ApiBody({ schema: { type: 'object', required: ['stt_rec'], properties: { stt_rec: { type: 'string' } }, additionalProperties: true } })
  async detail(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token); await this.permissions.require(actor, '02.01.01', 'read');
    const input = { ...query, ...body }; const error = this.required(input); if (error) return error;
    return this.ok(await this.vouchers.details(input, actor.user_id));
  }
  @Get('get') @ApiOperation({ summary: 'Xem chứng từ PK1' }) @ApiQuery({ name: 'stt_rec' })
  async get(@Query() input: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token); await this.permissions.require(actor, '02.01.01', 'read');
    const error = this.required(input); if (error) return error;
    const userId = actor.user_id;
    const rows = await this.vouchers.master(input, userId);
    const detail = await this.vouchers.details(input, userId);
    return rows.length ? this.ok({ master: rows[0], ...detail }) : { code: 'VALIDATE004', message: 'Not found.', data: null };
  }
}
