import { BadRequestException, Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { CurrencyRepository } from '../currency/currency.repository';
import { UnitRepository } from '../unit/unit.repository';
import { UnitOfMeasureRepository } from './unit-of-measure.repository';
import { GroupAndExpenseRepository } from './group-and-expense.repository';
import { SimpleDropdown, SimpleDropdownRepository } from './simple-dropdown.repository';

@ApiTags('Dropdown')
@Controller('dropdown')
@UseGuards(UserTokenGuard)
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
  async currencies(): Promise<object> {
    return { code: 200, message: '', data: { rows: await this.currency.getDropdown() } };
  }

  @Get('get-dmdvcs')
  @ApiOperation({ summary: 'Danh sách đơn vị cho dropdown', description: 'Người đã đăng nhập tạm thời được xem tất cả đơn vị.' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiResponse({ status: 200, description: 'Danh sách đơn vị.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async units(): Promise<object> {
    return { code: 200, message: '', data: { rows: await this.unit.getDropdown() } };
  }

  @Get('units-dvt')
  @ApiOperation({ summary: 'Danh sách đơn vị tính cho dropdown' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiResponse({ status: 200, description: 'Danh sách đơn vị tính.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async measurements(): Promise<object> {
    return { code: 200, message: '', data: { rows: await this.measurement.getDropdown() } };
  }

  @Get('get-dmnhkh')
  @ApiOperation({ summary: 'Danh sách nhóm khách hàng' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiQuery({ name: 'loai_nh', required: false, type: Number, description: 'Số nguyên lọc loại nhóm.' })
  @ApiResponse({ status: 200, description: 'Danh sách nhóm khách hàng.' })
  @ApiResponse({ status: 400, description: 'Tham số không hợp lệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async customerGroups(@Query('loai_nh') raw: unknown): Promise<object> {
    let type: number | undefined;
    if (raw !== undefined && raw !== '') {
      if (typeof raw !== 'string' || !/^-?\d{1,9}$/.test(raw)) throw new BadRequestException('Invalid loai_nh');
      type = Number(raw);
    }
    return { code: 200, message: '', data: { rows: await this.groups.customerGroups(type) } };
  }

  @Get('get-dmphi')
  @ApiOperation({ summary: 'Danh sách khoản phí' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiQuery({ name: 'ma_phi', required: false, type: String, description: 'Mã phí cần lọc.' })
  @ApiResponse({ status: 200, description: 'Danh sách khoản phí.' })
  @ApiResponse({ status: 400, description: 'Tham số không hợp lệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async expenses(@Query('ma_phi') raw: unknown): Promise<object> {
    if (raw !== undefined && (typeof raw !== 'string' || raw.length > 256)) throw new BadRequestException('Invalid ma_phi');
    return { code: 200, message: '', data: { rows: await this.groups.expenses(raw || undefined) } };
  }

  private async simpleList(kind: SimpleDropdown): Promise<object> {
    return { code: 200, message: '', data: { rows: await this.simple.get(kind) } };
  }

  @Get('units')
  @ApiOperation({ summary: 'Danh sách đơn vị' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách đơn vị.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async allUnits(): Promise<object> { return { code: 200, message: '', data: { rows: await this.simple.getUnits() } }; }

  @Get('accounts')
  @ApiOperation({ summary: 'Danh sách tài khoản' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách tài khoản.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  accounts(): Promise<object> { return this.simpleList('accounts'); }

  @Get('materials')
  @ApiOperation({ summary: 'Danh sách vật tư' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách vật tư.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  materials(): Promise<object> { return this.simpleList('materials'); }

  @Get('materials-type')
  @ApiOperation({ summary: 'Danh sách loại vật tư' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách loại vật tư.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  materialTypes(): Promise<object> { return this.simpleList('materialTypes'); }

  @Get('pp-tk')
  @ApiOperation({ summary: 'Danh sách phương pháp tính giá' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách phương pháp.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  pricingMethods(): Promise<object> { return this.simpleList('pricingMethods'); }

  @Get('taxs')
  @ApiOperation({ summary: 'Danh sách thuế' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách thuế.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  taxes(): Promise<object> { return this.simpleList('taxes'); }

  @Get('lots')
  @ApiOperation({ summary: 'Danh sách kho hoạt động' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách kho.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  lots(): Promise<object> { return this.simpleList('lots'); }

  @Get('get-dmkieukh')
  @ApiOperation({ summary: 'Danh sách kiểu khấu hao' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách kiểu khấu hao.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  depreciationTypes(): Promise<object> { return this.simpleList('depreciationTypes'); }

  @Get('get-dmnhomts')
  @ApiOperation({ summary: 'Danh sách nhóm tài sản' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách nhóm tài sản.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  assetGroups(): Promise<object> { return this.simpleList('assetGroups'); }

  @Get('get-dmplts')
  @ApiOperation({ summary: 'Danh sách phân loại tài sản' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách phân loại tài sản.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  assetCategories(): Promise<object> { return this.simpleList('assetCategories'); }

  @Get('get-dmbp')
  @ApiOperation({ summary: 'Danh sách bộ phận' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách bộ phận.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  departments(): Promise<object> { return this.simpleList('departments'); }

  @Get('get-dmcachhs')
  @ApiOperation({ summary: 'Danh sách cách hạch toán' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách cách hạch toán.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  accountingMethods(): Promise<object> { return this.simpleList('accountingMethods'); }

  @Get('get-dmcachpb')
  @ApiOperation({ summary: 'Danh sách cách phân bổ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách cách phân bổ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  allocationMethods(): Promise<object> { return this.simpleList('allocationMethods'); }

  @Get('get-dmdtpb')
  @ApiOperation({ summary: 'Danh sách đối tượng phân bổ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách đối tượng phân bổ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  allocationObjects(): Promise<object> { return this.simpleList('allocationObjects'); }

  @Get('get-dmnv')
  @ApiOperation({ summary: 'Danh sách nhân viên' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách nhân viên.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  employees(): Promise<object> { return this.simpleList('employees'); }

  @Get('get-dmplcc')
  @ApiOperation({ summary: 'Danh sách phân loại công cụ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách phân loại công cụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  toolCategories(): Promise<object> { return this.simpleList('toolCategories'); }

  @Get('get-dmtgcc')
  @ApiOperation({ summary: 'Danh sách tăng giảm công cụ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách tăng giảm công cụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  toolChanges(): Promise<object> { return this.simpleList('toolCategories'); }

  @Get('get-dmkieupb')
  @ApiOperation({ summary: 'Danh sách kiểu phân bổ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách kiểu phân bổ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  allocationTypes(): Promise<object> { return this.simpleList('allocationTypes'); }

  @Get('get-dmthck')
  @ApiOperation({ summary: 'Danh sách điều khoản chiết khấu' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách điều khoản chiết khấu.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  discountTerms(): Promise<object> { return this.simpleList('discountTerms'); }

  @Get('get-dmthue30')
  @ApiOperation({ summary: 'Danh sách thuế suất' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách thuế suất.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  taxRates(): Promise<object> { return this.simpleList('taxRates'); }

  @Get('get-dmms')
  @ApiOperation({ summary: 'Danh sách mẫu số' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách mẫu số.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  forms(): Promise<object> { return this.simpleList('forms'); }

  @Get('get-dmhd')
  @ApiOperation({ summary: 'Danh sách hợp đồng' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách hợp đồng.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  contracts(): Promise<object> { return this.simpleList('contracts'); }

  @Get('get-dmcc')
  @ApiOperation({ summary: 'Danh sách công cụ' })
  @ApiHeader({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Danh sách công cụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  tools(): Promise<object> { return this.simpleList('tools'); }

  @Get('get-dmnhphi')
  @ApiOperation({ summary: 'Danh sách nhóm phí' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'loai_nh', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Danh sách nhóm phí.' })
  @ApiResponse({ status: 400, description: 'Tham số không hợp lệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async expenseGroups(@Query('loai_nh') raw: unknown): Promise<object> {
    if (raw !== undefined && raw !== '' && (typeof raw !== 'string' || !/^-?\d{1,9}$/.test(raw))) throw new BadRequestException('Invalid loai_nh');
    return { code: 200, message: '', data: { rows: await this.groups.expenseGroups(raw === undefined || raw === '' ? undefined : Number(raw)) } };
  }

  @Get('get-dmnhthue')
  @ApiOperation({ summary: 'Danh sách nhóm thuế' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_nh', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Danh sách nhóm thuế.' })
  @ApiResponse({ status: 400, description: 'Tham số không hợp lệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async taxGroups(@Query('ma_nh') raw: unknown): Promise<object> {
    if (raw !== undefined && (typeof raw !== 'string' || raw.length > 256)) throw new BadRequestException('Invalid ma_nh');
    return { code: 200, message: '', data: { rows: await this.groups.taxGroups(raw || undefined) } };
  }

  @Get('get-dmnhomcc')
  @ApiOperation({ summary: 'Danh sách nhóm công cụ', description: 'Bỏ qua loai_nh vì cột không có trong database hiện tại.' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'loai_nh', required: false, type: String, description: 'Được bỏ qua.' })
  @ApiResponse({ status: 200, description: 'Danh sách nhóm công cụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async toolGroups(): Promise<object> {
    return { code: 200, message: '', data: { rows: await this.groups.toolGroups() } };
  }

  @Get('lotgroups-by-loai-nh')
  @ApiOperation({ summary: 'Danh sách nhóm lô theo loại' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'loai_nh', required: true, type: Number })
  @ApiResponse({ status: 200, description: 'Danh sách nhóm lô.' })
  @ApiResponse({ status: 400, description: 'Tham số không hợp lệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async lotGroups(@Query('loai_nh') raw: unknown): Promise<object> {
    if (typeof raw !== 'string' || !/^-?\d{1,9}$/.test(raw)) throw new BadRequestException('Invalid loai_nh');
    return { code: 200, message: '', data: { rows: await this.groups.lotGroups(Number(raw)) } };
  }

  @Get('get-dmtktggs')
  @ApiOperation({ summary: 'Danh sách loại chênh lệch theo biểu mẫu' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'form_id', required: true, type: String })
  @ApiResponse({ status: 200, description: 'Danh sách loại chênh lệch.' })
  @ApiResponse({ status: 400, description: 'Tham số không hợp lệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async revaluationAccounts(@Query('form_id') raw: unknown): Promise<object> {
    if (typeof raw !== 'string' || !raw || raw.length > 256) throw new BadRequestException('Invalid form_id');
    return { code: 200, message: '', data: { rows: await this.groups.revaluationAccounts(raw) } };
  }
}
