import { BadRequestException, Controller, Get, Inject, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { CurrencyRepository } from '../currency/currency.repository';
import { UnitRepository } from '../unit/unit.repository';
import { UnitOfMeasureRepository } from './unit-of-measure.repository';
import { GroupAndExpenseRepository } from './group-and-expense.repository';
import { SimpleDropdown, SimpleDropdownRepository } from './simple-dropdown.repository';
import { DropdownPage } from './dropdown-query';
import { DropdownResponseCacheInterceptor } from './dropdown-response-cache.interceptor';

@ApiTags('Dropdown')
@ApiQuery({ name: 'limit', required: false, type: Number, description: 'Mặc định 50, tối đa 100.' })
@ApiQuery({ name: 'offset', required: false, type: Number, description: 'Vị trí bắt đầu, mặc định 0, tối đa 100000.' })
@ApiQuery({ name: 'search', required: false, type: String, description: 'Tìm trên các cột mã/tên allowlist; tối đa 100 ký tự.' })
@Controller('dropdown')
@UseGuards(UserTokenGuard)
@UseInterceptors(DropdownResponseCacheInterceptor)
export class DropdownController {
  constructor(
    @Inject(CurrencyRepository) private readonly currency: CurrencyRepository,
    @Inject(UnitRepository) private readonly unit: UnitRepository,
    @Inject(UnitOfMeasureRepository) private readonly measurement: UnitOfMeasureRepository,
    @Inject(GroupAndExpenseRepository) private readonly groups: GroupAndExpenseRepository,
    @Inject(SimpleDropdownRepository) private readonly simple: SimpleDropdownRepository,
  ) {}

  @Get('dmnt')
  @ApiOperation({ summary: 'Danh sách tiền tệ cho dropdown' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiResponse({ status: 200, description: 'Danh sách tiền tệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async currencies(@Query() query: Record<string, unknown>): Promise<object> {
    return this.response(await this.currency.getDropdown(query));
  }

  @Get('get-dmdvcs')
  @ApiOperation({ summary: 'Danh sách đơn vị cho dropdown', description: 'Người đã đăng nhập tạm thời được xem tất cả đơn vị.' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiResponse({ status: 200, description: 'Danh sách đơn vị.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async units(@Query() query: Record<string, unknown>): Promise<object> {
    return this.response(await this.unit.getDropdown(query));
  }

  @Get('units-dvt')
  @ApiOperation({ summary: 'Danh sách đơn vị tính cho dropdown' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiResponse({ status: 200, description: 'Danh sách đơn vị tính.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async measurements(@Query() query: Record<string, unknown>): Promise<object> {
    return this.response(await this.measurement.getDropdown(query));
  }

  @Get('get-dmnhkh')
  @ApiOperation({ summary: 'Danh sách nhóm khách hàng' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiQuery({ name: 'loai_nh', required: false, type: Number, description: 'Số nguyên lọc loại nhóm.' })
  @ApiResponse({ status: 200, description: 'Danh sách nhóm khách hàng.' })
  @ApiResponse({ status: 400, description: 'Tham số không hợp lệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async customerGroups(@Query() query: Record<string, unknown>): Promise<object> {
    const raw = query.loai_nh;
    let type: number | undefined;
    if (raw !== undefined && raw !== '') {
      if (typeof raw !== 'string' || !/^-?\d{1,9}$/.test(raw)) throw new BadRequestException('Invalid loai_nh');
      type = Number(raw);
    }
    return this.response(await this.groups.customerGroups(type, query));
  }

  @Get('get-dmphi')
  @ApiOperation({ summary: 'Danh sách khoản phí' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiQuery({ name: 'ma_phi', required: false, type: String, description: 'Mã phí cần lọc.' })
  @ApiResponse({ status: 200, description: 'Danh sách khoản phí.' })
  @ApiResponse({ status: 400, description: 'Tham số không hợp lệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async expenses(@Query() query: Record<string, unknown>): Promise<object> {
    const raw = query.ma_phi;
    if (raw !== undefined && (typeof raw !== 'string' || raw.length > 256)) throw new BadRequestException('Invalid ma_phi');
    return this.response(await this.groups.expenses(raw || undefined, query));
  }

  private response(result: DropdownPage<Record<string, unknown>>): object {
    return { code: 200, message: '', data: { rows: result.rows, pagination: result.pagination } };
  }

  private async simpleList(kind: SimpleDropdown, query: Record<string, unknown>): Promise<object> {
    return this.response(await this.simple.get(kind, query));
  }

  @Get('units')
  @ApiOperation({ summary: 'Danh sách đơn vị' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách đơn vị.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async allUnits(@Query() query: Record<string, unknown>): Promise<object> { return this.response(await this.simple.getUnits(query)); }

  @Get('accounts')
  @ApiOperation({ summary: 'Danh sách tài khoản' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách tài khoản.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  accounts(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('accounts', query); }

  @Get('materials')
  @ApiOperation({ summary: 'Danh sách vật tư' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách vật tư.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  materials(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('materials', query); }

  @Get('materials-type')
  @ApiOperation({ summary: 'Danh sách loại vật tư' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách loại vật tư.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  materialTypes(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('materialTypes', query); }

  @Get('pp-tk')
  @ApiOperation({ summary: 'Danh sách phương pháp tính giá' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách phương pháp.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  pricingMethods(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('pricingMethods', query); }

  @Get('taxs')
  @ApiOperation({ summary: 'Danh sách thuế' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách thuế.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  taxes(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('taxes', query); }

  @Get('lots')
  @ApiOperation({ summary: 'Danh sách kho hoạt động' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách kho.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  lots(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('lots', query); }

  @Get('get-dmkieukh')
  @ApiOperation({ summary: 'Danh sách kiểu khấu hao' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách kiểu khấu hao.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  depreciationTypes(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('depreciationTypes', query); }

  @Get('get-dmnhomts')
  @ApiOperation({ summary: 'Danh sách nhóm tài sản' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách nhóm tài sản.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  assetGroups(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('assetGroups', query); }

  @Get('get-dmplts')
  @ApiOperation({ summary: 'Danh sách phân loại tài sản' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách phân loại tài sản.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  assetCategories(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('assetCategories', query); }

  @Get('get-dmbp')
  @ApiOperation({ summary: 'Danh sách bộ phận' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách bộ phận.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  departments(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('departments', query); }

  @Get('get-dmcachhs')
  @ApiOperation({ summary: 'Danh sách cách hạch toán' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách cách hạch toán.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  accountingMethods(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('accountingMethods', query); }

  @Get('get-dmcachpb')
  @ApiOperation({ summary: 'Danh sách cách phân bổ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách cách phân bổ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  allocationMethods(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('allocationMethods', query); }

  @Get('get-dmdtpb')
  @ApiOperation({ summary: 'Danh sách đối tượng phân bổ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách đối tượng phân bổ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  allocationObjects(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('allocationObjects', query); }

  @Get('get-dmnv')
  @ApiOperation({ summary: 'Danh sách nhân viên' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách nhân viên.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  employees(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('employees', query); }

  @Get('get-dmplcc')
  @ApiOperation({ summary: 'Danh sách phân loại công cụ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách phân loại công cụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  toolCategories(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('toolCategories', query); }

  @Get('get-dmtgcc')
  @ApiOperation({ summary: 'Danh sách tăng giảm công cụ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách tăng giảm công cụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  toolChanges(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('toolCategories', query); }

  @Get('get-dmkieupb')
  @ApiOperation({ summary: 'Danh sách kiểu phân bổ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách kiểu phân bổ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  allocationTypes(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('allocationTypes', query); }

  @Get('get-dmthck')
  @ApiOperation({ summary: 'Danh sách điều khoản chiết khấu' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách điều khoản chiết khấu.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  discountTerms(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('discountTerms', query); }

  @Get('get-dmthue30')
  @ApiOperation({ summary: 'Danh sách thuế suất' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách thuế suất.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  taxRates(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('taxRates', query); }

  @Get('get-dmms')
  @ApiOperation({ summary: 'Danh sách mẫu số' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách mẫu số.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  forms(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('forms', query); }

  @Get('get-dmhd')
  @ApiOperation({ summary: 'Danh sách hợp đồng' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách hợp đồng.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  contracts(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('contracts', query); }

  @Get('get-dmcc')
  @ApiOperation({ summary: 'Danh sách công cụ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách công cụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  tools(@Query() query: Record<string, unknown>): Promise<object> { return this.simpleList('tools', query); }

  @Get('get-dmnhphi')
  @ApiOperation({ summary: 'Danh sách nhóm phí' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'loai_nh', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Danh sách nhóm phí.' })
  @ApiResponse({ status: 400, description: 'Tham số không hợp lệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async expenseGroups(@Query() query: Record<string, unknown>): Promise<object> {
    const raw = query.loai_nh;
    if (raw !== undefined && raw !== '' && (typeof raw !== 'string' || !/^-?\d{1,9}$/.test(raw))) throw new BadRequestException('Invalid loai_nh');
    return this.response(await this.groups.expenseGroups(raw === undefined || raw === '' ? undefined : Number(raw), query));
  }

  @Get('get-dmnhthue')
  @ApiOperation({ summary: 'Danh sách nhóm thuế' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_nh', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Danh sách nhóm thuế.' })
  @ApiResponse({ status: 400, description: 'Tham số không hợp lệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async taxGroups(@Query() query: Record<string, unknown>): Promise<object> {
    const raw = query.ma_nh;
    if (raw !== undefined && (typeof raw !== 'string' || raw.length > 256)) throw new BadRequestException('Invalid ma_nh');
    return this.response(await this.groups.taxGroups(raw || undefined, query));
  }

  @Get('get-dmnhomcc')
  @ApiOperation({ summary: 'Danh sách nhóm công cụ', description: 'Bỏ qua loai_nh vì cột không có trong database hiện tại.' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'loai_nh', required: false, type: String, description: 'Được bỏ qua.' })
  @ApiResponse({ status: 200, description: 'Danh sách nhóm công cụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async toolGroups(@Query() query: Record<string, unknown>): Promise<object> {
    return this.response(await this.groups.toolGroups(query));
  }

  @Get('lotgroups-by-loai-nh')
  @ApiOperation({ summary: 'Danh sách nhóm lô theo loại' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'loai_nh', required: true, type: Number })
  @ApiResponse({ status: 200, description: 'Danh sách nhóm lô.' })
  @ApiResponse({ status: 400, description: 'Tham số không hợp lệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async lotGroups(@Query() query: Record<string, unknown>): Promise<object> {
    const raw = query.loai_nh;
    if (typeof raw !== 'string' || !/^-?\d{1,9}$/.test(raw)) throw new BadRequestException('Invalid loai_nh');
    return this.response(await this.groups.lotGroups(Number(raw), query));
  }

  @Get('get-dmtktggs')
  @ApiOperation({ summary: 'Danh sách loại chênh lệch theo biểu mẫu' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'form_id', required: true, type: String })
  @ApiResponse({ status: 200, description: 'Danh sách loại chênh lệch.' })
  @ApiResponse({ status: 400, description: 'Tham số không hợp lệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async revaluationAccounts(@Query() query: Record<string, unknown>): Promise<object> {
    const raw = query.form_id;
    if (typeof raw !== 'string' || !raw || raw.length > 256) throw new BadRequestException('Invalid form_id');
    return this.response(await this.groups.revaluationAccounts(raw, query));
  }
}
