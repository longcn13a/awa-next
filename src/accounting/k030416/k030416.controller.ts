import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { CatalogSearch, InvalidCatalogSearch } from '../../catalog/shared/search-options';
import { K030416Actor, K030416Repository } from './k030416.repository';

type Input = Record<string, unknown>;
const ok = (data: unknown): object => ({ code: 200, message: '', data });
const error = (code: string, message: string, field?: string): object => ({ code, message, data: null, ...(field && { field }) });
const badRequest = (response: object): never => { throw new BadRequestException(response); };
const textFields = [
  'ma_tra_cuu', 'so_ku', 'ten_ku', 'ten_ku2', 'ma_vv', 'ma_hd', 'ma_hdm', 'ma_nt', 'nh_ku1',
  'nh_ku2', 'nh_ku3', 'ghi_chu', 'ma_ku_me', 'tk', 'ma_kh',
];
const numericFields = ['tien_nt0', 'lai_suat1', 'lai_suat2', 'sn_vay'];
const dateFields = ['ngay_ku', 'ngay_ku1', 'ngay_ku2'];

function validateCode(value: unknown, field: string): { value: string } | { error: object } {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) {
    return { error: error('VALIDATE001', 'The value is required.', field) };
  }
  if (typeof value !== 'string' || value.includes('\0') || value.length > 16) {
    return { error: error('VALIDATE002', 'The value is invalid.', field) };
  }
  return { value };
}

function validateRequiredString(value: unknown, field: string): object | undefined {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) {
    return error('VALIDATE001', 'The value is required.', field);
  }
  if (typeof value !== 'string' || value.includes('\0')) return error('VALIDATE002', 'The value is invalid.', field);
  return undefined;
}

function validateFields(input: Input, allowEmptyDefaults = false): object | undefined {
  for (const field of textFields) {
    const value = input[field];
    if (value !== undefined && value !== null && typeof value !== 'string') {
      return error('VALIDATE002', 'The value is invalid.', field);
    }
  }
  for (const field of numericFields) {
    const value = input[field];
    if (value === undefined || value === null) continue;
    if (value === '') {
      if (allowEmptyDefaults) continue;
      return error('VALIDATE002', 'The value is invalid.', field);
    }
    const valid = typeof value === 'number'
      ? Number.isFinite(value)
      : typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value.trim());
    if (!valid) return error('VALIDATE002', 'The value is invalid.', field);
  }
  for (const field of dateFields) {
    const value = input[field];
    if (value === undefined || value === null) continue;
    if (value === '') {
      if (allowEmptyDefaults) continue;
      return error('VALIDATE002', 'The value is invalid.', field);
    }
    const time = value instanceof Date ? value.getTime() : typeof value === 'string' ? Date.parse(value) : Number.NaN;
    if (Number.isNaN(time)) {
      return error('VALIDATE002', 'The value is invalid.', field);
    }
  }
  const status = input.status1;
  if (status !== undefined && status !== null && status !== '' && !['0', '1'].includes(String(status))) {
    return error('VALIDATE002', 'The value is invalid.', 'status1');
  }
  const repayment = input.tinh_tra;
  if (repayment !== undefined && repayment !== null) {
    if (!(repayment === '' && allowEmptyDefaults) && !['0', '1'].includes(String(repayment))) {
      return error('VALIDATE002', 'The value is invalid.', 'tinh_tra');
    }
  }
  return undefined;
}

@ApiTags('K030416')
@ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
@UseGuards(UserTokenGuard)
@Controller('k030416')
export class K030416Controller {
  constructor(
    @Inject(K030416Repository) private readonly catalog: K030416Repository,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @Get('get')
  @ApiOperation({ summary: 'Xem chi tiết danh mục khoản vay' })
  @ApiQuery({ name: 'ma_ku', required: true, schema: { type: 'string', maxLength: 16 } })
  @ApiResponse({ status: 200, description: 'Chi tiết danh mục.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async get(@Query() input: Input): Promise<object> {
    const code = validateCode(input.ma_ku, 'ma_ku');
    if ('error' in code) return badRequest(code.error);
    const row = await this.catalog.get(code.value);
    return row ? ok(row) : badRequest(error('VALIDATE004', 'Not found.'));
  }

  @Put('search')
  @ApiOperation({
    summary: 'Tìm danh mục khoản vay',
    description: 'Tìm trên ma_ku/ten_ku; select/sort chỉ chấp nhận cột đã biết của v_dmku; limit tối đa 1000.',
  })
  @ApiBody({ required: false, schema: { type: 'object', properties: {
    select: { type: 'string', example: 'ma_ku,ten_ku,ma_nt' },
    search: { type: 'string', maxLength: 256, example: '' },
    limit: { type: 'integer', maximum: 1000, example: 10 },
    skip: { type: 'integer', maximum: 1000000, example: 0 },
    sort: { type: 'string', example: 'ma_ku ASC, ten_ku ASC' },
  } } })
  @ApiResponse({ status: 200, description: 'Tổng số và danh sách kết quả; danh sách rỗng là kết quả hợp lệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async search(@Body() body: Input | undefined, @Query() query: Input): Promise<object> {
    try {
      const input: CatalogSearch = { ...query, ...body };
      return ok(await this.catalog.search(input));
    } catch (cause) {
      if (cause instanceof InvalidCatalogSearch) return badRequest(error('VALIDATE002', 'The value is invalid.'));
      throw cause;
    }
  }

  @Post('add')
  @HttpCode(200)
  @ApiOperation({ summary: 'Thêm danh mục khoản vay' })
  @ApiBody({ schema: { type: 'object', required: ['ma_ku', 'ma_tra_cuu', 'ngay_ku'], properties: {
    ma_ku: { type: 'string', maxLength: 16 },
    ma_tra_cuu: { type: 'string' },
    ngay_ku: { type: 'string', format: 'date-time' },
    so_ku: { type: 'string' },
    ten_ku: { type: 'string' },
    ten_ku2: { type: 'string' },
    ma_ku_me: { type: 'string' },
    ma_kh: { type: 'string' },
    ngay_ku1: { type: 'string', format: 'date-time' },
    ngay_ku2: { type: 'string', format: 'date-time' },
    tk: { type: 'string' },
    ma_nt: { type: 'string' },
    ma_hdm: { type: 'string' },
    ma_hd: { type: 'string' },
    ma_vv: { type: 'string' },
    ghi_chu: { type: 'string' },
    status1: { type: 'string', enum: ['0', '1'] },
    sn_vay: { type: 'number' },
    tien_nt0: { type: 'number' },
    lai_suat1: { type: 'number' },
    lai_suat2: { type: 'number' },
    tinh_tra: { type: 'integer', enum: [0, 1] },
  } } })
  @ApiResponse({ status: 200, description: 'Thêm thành công hoặc trả lỗi duplicate trong response.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async add(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body };
    const code = validateCode(input.ma_ku, 'ma_ku');
    if ('error' in code) return badRequest(code.error);
    const requiredString = validateRequiredString(input.ma_tra_cuu, 'ma_tra_cuu');
    if (requiredString) return badRequest(requiredString);
    const requiredDate = input.ngay_ku;
    if (requiredDate === undefined || requiredDate === null || requiredDate === '') {
      return badRequest(error('VALIDATE001', 'The value is required.', 'ngay_ku'));
    }
    const issue = validateFields(input, true);
    if (issue) return badRequest(issue);
    const actor: K030416Actor = await this.auth.authenticatedActor(token);
    const result = await this.catalog.create(code.value, input, actor);
    return result === 'success' ? ok('successful') : badRequest(error('VALIDATE003', 'The value is existed.'));
  }

  @Put('update')
  @ApiOperation({ summary: 'Cập nhật danh mục khoản vay' })
  @ApiBody({ schema: { type: 'object', required: ['ma_ku'], properties: {
    ma_ku: { type: 'string', maxLength: 16 },
    ma_tra_cuu: { type: 'string' },
    ngay_ku: { type: 'string', format: 'date-time' },
    so_ku: { type: 'string' },
    ten_ku: { type: 'string' },
    ten_ku2: { type: 'string' },
    ma_ku_me: { type: 'string' },
    ma_kh: { type: 'string' },
    ngay_ku1: { type: 'string', format: 'date-time' },
    ngay_ku2: { type: 'string', format: 'date-time' },
    tk: { type: 'string' },
    ma_nt: { type: 'string' },
    ma_hdm: { type: 'string' },
    ma_hd: { type: 'string' },
    ma_vv: { type: 'string' },
    ghi_chu: { type: 'string' },
    status1: { type: 'string', enum: ['0', '1'] },
    sn_vay: { type: 'number' },
    tien_nt0: { type: 'number' },
    lai_suat1: { type: 'number' },
    lai_suat2: { type: 'number' },
    tinh_tra: { type: 'integer', enum: [0, 1] },
  } } })
  @ApiResponse({ status: 200, description: 'Cập nhật thành công hoặc trả lỗi nghiệp vụ trong response.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async update(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body };
    const code = validateCode(input.ma_ku, 'ma_ku');
    if ('error' in code) return badRequest(code.error);
    const issue = validateFields(input);
    if (issue) return badRequest(issue);
    const actor: K030416Actor = await this.auth.authenticatedActor(token);
    const result = await this.catalog.update(code.value, input, actor);
    if (result === 'missing') return badRequest(error('VALIDATE003', 'The value is not existed.'));
    return ok('successful');
  }

  @Delete('delete')
  @HttpCode(200)
  @ApiOperation({ summary: 'Xóa danh mục khoản vay', description: 'Chặn xóa nếu còn tham chiếu theo cấu hình danh mục.' })
  @ApiBody({ schema: { type: 'object', required: ['ma_ku'], properties: { ma_ku: { type: 'string', maxLength: 16 } } } })
  @ApiResponse({ status: 200, description: 'Xóa thành công hoặc trả lỗi nghiệp vụ trong response.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async delete(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body };
    const code = validateCode(input.ma_ku, 'ma_ku');
    if ('error' in code) return badRequest(code.error);
    const actor: K030416Actor = await this.auth.authenticatedActor(token);
    const result = await this.catalog.delete(code.value, actor);
    return result === 'success' ? ok('successful') : badRequest(error('ACTION003', 'Do not delete successful.'));
  }

  @Put('replace')
  @ApiOperation({ summary: 'Thay mã danh mục khoản vay', description: 'Chuyển mã trong các bảng tham chiếu được cấu hình; nếu mã mới tồn tại, hợp nhất bằng cách xóa dòng mã cũ.' })
  @ApiBody({ schema: { type: 'object', required: ['old_ma_ku', 'new_ma_ku'], properties: {
    old_ma_ku: { type: 'string', maxLength: 16 },
    new_ma_ku: { type: 'string', maxLength: 16 },
  } } })
  @ApiResponse({ status: 200, description: 'Thay mã thành công hoặc trả lỗi nghiệp vụ trong response.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async replace(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body };
    const oldCode = validateCode(input.old_ma_ku, 'old_ma_ku');
    if ('error' in oldCode) return badRequest(oldCode.error);
    const newCode = validateCode(input.new_ma_ku, 'new_ma_ku');
    if ('error' in newCode) return badRequest(newCode.error);
    const actor: K030416Actor = await this.auth.authenticatedActor(token);
    const result = await this.catalog.replace(oldCode.value, newCode.value, actor);
    return result === 'success'
      ? ok('successful')
      : badRequest(error('VALIDATE002', 'The value is invalid.', 'new_ma_ku'));
  }
}
