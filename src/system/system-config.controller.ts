import { Body, Controller, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserTokenGuard } from '../auth/user-token.guard';
import { SystemConfigRepository } from './system-config.repository';

const formCodes: Record<string, string> = { k080104: 'PXD', k080102: 'PND', k080107: 'PXE', k080109: 'PXV', k050140: 'HDM', k050146: 'PNK', k050124: 'PNA', k050128: 'PNC' };
@ApiTags('System configuration')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('system')
export class SystemConfigController {
  constructor(@Inject(SystemConfigRepository) private readonly config: SystemConfigRepository) {}
  private response(data: unknown): object { return { code: 200, message: '', data }; }
  private validate(input: Record<string, unknown>, field: string): object | undefined {
    const value = input[field];
    if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return { code: 'VALIDATE001', message: 'The value is required.', field, data: null };
    if (typeof value !== 'string' || value.length > 256) return { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null };
    return undefined;
  }
  private form(input: Record<string, unknown>): { code?: string | null; error?: object } {
    const error = this.validate(input, 'form_id'); if (error) return { error };
    if (input.ma_ct !== undefined && input.ma_ct !== null && (typeof input.ma_ct !== 'string' || input.ma_ct.length > 256)) return { error: { code: 'VALIDATE002', message: 'The value is invalid.', field: 'ma_ct', data: null } };
    return { code: Object.hasOwn(formCodes, input.form_id as string) ? formCodes[input.form_id as string] : (input.ma_ct as string | null | undefined) ?? null };
  }
  @Put('system-parameter')
  @ApiOperation({ summary: 'Đọc tham số hệ thống' })
  async parameters(): Promise<object> { return this.response(await this.config.parameters()); }

  @Put('system-var')
  @ApiOperation({ summary: 'Đọc biến hệ thống' })
  @ApiBody({ schema: { type: 'object', required: ['name'], properties: { name: { type: 'string' } } } })
  async variable(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    const input = { ...query, ...body }; const error = this.validate(input, 'name'); if (error) return error;
    return this.response(await this.config.variable(input.name as string));
  }

  @Put('display-controls-by-dmctct')
  @ApiOperation({ summary: 'Đọc cấu hình hiển thị chứng từ' })
  @ApiBody({ schema: { type: 'object', required: ['form_id'], properties: { form_id: { type: 'string' }, ma_ct: { type: 'string' } } } })
  async controls(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    const form = this.form({ ...query, ...body }); if (form.error) return form.error;
    return this.response(await this.config.controls(form.code ?? null));
  }

  @Put('value-template-by-dmct')
  @ApiOperation({ summary: 'Đọc mẫu giá trị chứng từ' })
  @ApiBody({ schema: { type: 'object', required: ['form_id'], properties: { form_id: { type: 'string' }, ma_ct: { type: 'string' } } } })
  async template(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    const form = this.form({ ...query, ...body }); if (form.error) return form.error;
    return this.response(await this.config.template(form.code ?? null));
  }
}
