import { Controller, Get, Headers, Inject, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { ScopedDropdown, ScopedDropdownRepository } from './scoped-dropdown.repository';
import { ProceduralDropdownRepository } from './procedural-dropdown.repository';

@ApiTags('Dropdown')
@Controller('dropdown')
@UseGuards(UserTokenGuard)
export class ScopedDropdownController {
  constructor(@Inject(AuthService) private readonly auth: AuthService, @Inject(ScopedDropdownRepository) private readonly repository: ScopedDropdownRepository, @Inject(ProceduralDropdownRepository) private readonly procedural: ProceduralDropdownRepository) {}

  private async list(kind: ScopedDropdown, token: unknown, query: Record<string, unknown>): Promise<object> {
    const scope = await this.auth.divisionScope(token);
    const input = { ...query };
    if (kind === 'dmvt' && ['k080111', 'k080112', 'k080113'].includes(String(input.form_id))) {
      if (input.vt_ton_kho === undefined) input.vt_ton_kho = '1';
      if (input.gia_ton === undefined) input.gia_ton = '1';
    }
    return { code: 200, message: '', data: { rows: await this.repository.get(kind, input, scope) } };
  }

  @Get('get-dmhd-magd1')
  @ApiOperation({ summary: 'Danh sách thanh toán theo chứng từ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiQuery({ name: 'ma_kh', required: false, type: String })
  @ApiQuery({ name: 'ma_nt', required: false, type: String })
  @ApiQuery({ name: 'stt_rec', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Danh sách thanh toán.' })
  @ApiResponse({ status: 403, description: 'Không có quyền đơn vị.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async payments(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> {
    const scope = await this.auth.divisionScope(token);
    return { code: 200, message: '', data: { rows: await this.procedural.get('payment', query, scope) } };
  }

  @Get('get-dmdtpbck')
  @ApiOperation({ summary: 'Danh sách đối tượng phân bổ chiết khấu' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiQuery({ name: 'doi_tuong', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Danh sách đối tượng phân bổ.' })
  @ApiResponse({ status: 403, description: 'Không có quyền đơn vị.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async allocation(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> {
    const scope = await this.auth.divisionScope(token);
    return { code: 200, message: '', data: { rows: await this.procedural.get('allocation', query, scope) } };
  }

  @Get('get-dmts')
  @ApiOperation({ summary: 'Danh sách tài sản theo đơn vị được phân quyền' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách tài sản.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  assetsSummary(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmts', token, query); }

  @Get('get-dmnhtk0')
  @ApiOperation({ summary: 'Danh sách nhóm tài khoản' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách nhóm tài khoản.' })
  @ApiResponse({ status: 403, description: 'Không thể xác định phạm vi đơn vị.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  accountGroups(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmnhtk0', token, query); }

  @Get('dmqdvt-by-ma-vt')
  @ApiOperation({ summary: 'Danh sách quy đổi đơn vị tính theo vật tư' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_vt', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Danh sách quy đổi đơn vị tính.' })
  @ApiResponse({ status: 403, description: 'Không thể xác định phạm vi đơn vị.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  conversions(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmqdvt', token, query); }

  @Get('get-dmbpts')
  @ApiOperation({ summary: 'Danh sách bộ phận tài sản theo đơn vị được phân quyền' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Danh sách bộ phận tài sản.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  assets(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmbpts', token, query); }

  @Get('get-dmbpcc')
  @ApiOperation({ summary: 'Danh sách bộ phận công cụ theo đơn vị được phân quyền' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Danh sách bộ phận công cụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  tools(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmbpcc', token, query); }

  @Get('get-dmts0')
  @ApiOperation({ summary: 'Danh sách tài sản theo đơn vị được phân quyền' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiQuery({ name: 'kieu_kh', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Danh sách tài sản.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  assetList(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmts0', token, query); }

  @Get('get-dmcc0')
  @ApiOperation({ summary: 'Danh sách công cụ theo đơn vị được phân quyền' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Danh sách công cụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  toolList(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmcc0', token, query); }

  @Get('dmlot')
  @ApiOperation({ summary: 'Dropdown dmlot' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra0(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmlot', token, query); }

  @Get('dmlotxuat')
  @ApiOperation({ summary: 'Dropdown dmlotxuat' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiQuery({ name: 'ma_vt', required: false, type: String })
  @ApiQuery({ name: 'ma_kho', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra1(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmlotxuat', token, query); }

  @Get('get-dmvv')
  @ApiOperation({ summary: 'Dropdown get-dmvv' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'su_dung', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra2(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmvv', token, query); }

  @Get('get-dmkh')
  @ApiOperation({ summary: 'Dropdown get-dmkh' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra3(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmkh', token, query); }

  @Get('get-dmvt')
  @ApiOperation({ summary: 'Dropdown get-dmvt' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'vt_ton_kho', required: false, type: String })
  @ApiQuery({ name: 'gia_ton', required: false, type: String })
  @ApiQuery({ name: 'loai_vt', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiQuery({ name: 'form_id', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra4(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmvt', token, query); }

  @Get('get-dmkho')
  @ApiOperation({ summary: 'Dropdown get-dmkho' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra5(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmkho', token, query); }

  @Get('get-dmbpht')
  @ApiOperation({ summary: 'Dropdown get-dmbpht' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra6(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmbpht', token, query); }

  @Get('get-dmtd4')
  @ApiOperation({ summary: 'Dropdown get-dmtd4' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra7(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmtd4', token, query); }

  @Get('get-dmhdm')
  @ApiOperation({ summary: 'Dropdown get-dmhdm' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra8(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmhdm', token, query); }

  @Get('get-lsxph')
  @ApiOperation({ summary: 'Dropdown get-lsxph' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra9(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('lsxph', token, query); }

  @Get('get-dmku')
  @ApiOperation({ summary: 'Dropdown get-dmku' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status1', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra10(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmku', token, query); }

  @Get('get-dmtd')
  @ApiOperation({ summary: 'Dropdown get-dmtd' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra11(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmtd', token, query); }

  @Get('get-dmtd2')
  @ApiOperation({ summary: 'Dropdown get-dmtd2' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra12(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmtd2', token, query); }

  @Get('get-dmtd3')
  @ApiOperation({ summary: 'Dropdown get-dmtd3' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra13(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmtd3', token, query); }

  @Get('get-dmtgts')
  @ApiOperation({ summary: 'Dropdown get-dmtgts' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'loai_tg_ts', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra14(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmtgts', token, query); }

  @Get('get-dmmauhd30')
  @ApiOperation({ summary: 'Dropdown get-dmmauhd30' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  extra15(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmmauhd30', token, query); }

  @Get('get-dmqs')
  @ApiOperation({ summary: 'Dropdown get-dmqs' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_cts', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiQuery({ name: 'form_id', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  formRoute0(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmqs', token, query); }

  @Get('warehouse-by-form-id')
  @ApiOperation({ summary: 'Dropdown warehouse-by-form-id' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiQuery({ name: 'form_id', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  formRoute1(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('warehouseForm', token, query); }

  @Get('materials-by-form-id')
  @ApiOperation({ summary: 'Dropdown materials-by-form-id' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiQuery({ name: 'form_id', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  formRoute2(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('materialsForm', token, query); }

  @Get('get-dmmagd')
  @ApiOperation({ summary: 'Dropdown get-dmmagd' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_gd', required: false, type: String })
  @ApiQuery({ name: 'ma_ct', required: false, type: String })
  @ApiQuery({ name: 'form_id', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  formRoute3(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmmagd', token, query); }

  @Get('get-dmtk')
  @ApiOperation({ summary: 'Dropdown get-dmtk' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'tk_cn', required: false, type: String })
  @ApiQuery({ name: 'loai_tk', required: false, type: String })
  @ApiQuery({ name: 'form_id', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  formRoute4(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmtk', token, query); }

  @Get('get-dmPost')
  @ApiOperation({ summary: 'Dropdown get-dmPost' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_ct', required: false, type: String })
  @ApiQuery({ name: 'has_all', required: false, type: String })
  @ApiQuery({ name: 'form_id', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  formRoute5(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmpost', token, query); }

  @Get('get-dmhd-search')
  @ApiOperation({ summary: 'Dropdown get-dmhd-search' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'ma_dvcs', required: false, type: String })
  @ApiQuery({ name: 'form_id', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Dropdown rows.' })
  @ApiResponse({ status: 403, description: 'Division scope cannot be verified.' })
  @ApiResponse({ status: 503, description: 'Database unavailable.' })
  formRoute6(@Headers('token') token: unknown, @Query() query: Record<string, unknown>): Promise<object> { return this.list('dmhdsearch', token, query); }
}
