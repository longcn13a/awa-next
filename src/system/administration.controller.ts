import { Body, Controller, Get, Headers, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../auth/auth.service';
import { UserTokenGuard } from '../auth/user-token.guard';
import { AdministrationRepository } from './administration.repository';
type Input = Record<string, unknown>;
@ApiTags('Administration') @ApiHeader({ name: 'token', required: true }) @UseGuards(UserTokenGuard) @Controller()
export class AdministrationController {
  constructor(@Inject(AdministrationRepository) private readonly admin: AdministrationRepository, @Inject(AuthService) private readonly auth: AuthService) {}
  private validate(input: Input, fields: string[]): object | undefined {
    for (const field of fields) {
      const value = input[field];
      if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return { code: 'VALIDATE001', message: 'The value is required.', field, data: null };
      if (typeof value !== 'string' || value.length > 4096) return { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null };
    }
    return undefined;
  }
  @Put('k010149/system-parameters-list') @ApiOperation({ summary: 'Đọc danh sách tham số hệ thống theo đơn vị' }) @ApiBody({ schema: { type: 'object', required: ['ma_dvcs'], properties: { ma_dvcs: { type: 'string' } } } })
  async list(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body }; const error = this.validate(input, ['ma_dvcs']); if (error) return error;
    const rows = await this.admin.options(await this.auth.authenticatedActor(token), input.ma_dvcs as string);
    return { code: 200, message: '', data: { rows } };
  }
  @Get('k010149/system-parameters') @ApiOperation({ summary: 'Xem tham số hệ thống' }) @ApiQuery({ name: 'name' })
  async detail(@Query() query: Input): Promise<object> {
    const error = this.validate(query, ['name']); if (error) return error;
    const data = await this.admin.option(query.name as string);
    return data ? { code: 200, message: '', data } : { code: 'SYS051', message: 'The query to DB fail.', data: null };
  }
  @Put('k010149/system-parameters') @ApiOperation({ summary: 'Cập nhật tham số hệ thống' }) @ApiBody({ schema: { type: 'object', required: ['name', 'value', 'ma_dvcs'], properties: { name: { type: 'string' }, value: { type: 'string' }, ma_dvcs: { type: 'string' } } } })
  async update(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body }; const error = this.validate(input, ['name', 'value', 'ma_dvcs']); if (error) return error;
    await this.admin.updateOption(input.name as string, input.value as string, input.ma_dvcs as string, await this.auth.authenticatedActor(token));
    return { code: 200, message: '', data: 'successful' };
  }
  @Get('k010430/working-history') @ApiOperation({ summary: 'Xem lịch sử làm việc' }) @ApiQuery({ name: 'user_name' })
  async history(@Query() input: Input): Promise<object> {
    const error = this.validate(input, ['user_name']); if (error) return error;
    return { code: 200, message: '', data: { row: await this.admin.history(input.user_name as string) } };
  }
}
