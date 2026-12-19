import { Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { CatalogSearch, InvalidCatalogSearch } from '../../catalog/shared/search-options';
import { K030415Actor, K030415Repository } from './k030415.repository';

type Input = Record<string, unknown>;
const ok = (data: unknown): object => ({ code: 200, message: '', data });
const error = (code: string, message: string, field?: string): object => ({ code, message, data: null, ...(field && { field }) });
const textLimits: Record<string, number> = {
  tk_nh: 24, tinh_thanh: 24, dien_thoai: 50, fax: 40, e_mail: 256, home_page: 32, doi_tac: 32,
  ma_so_thue: 18, ghi_chu: 4000, ten_nh: 254, ten_nh2: 254,
};
const textFields = Object.keys(textLimits);

function validateCode(value: unknown, field: string): { value: string } | { error: object } {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) {
    return { error: error('VALIDATE001', 'The value is required.', field) };
  }
  if (typeof value !== 'string' || value.includes('\0') || [...value].length > 16) {
    return { error: error('VALIDATE002', 'The value is invalid.', field) };
  }
  return { value };
}

function validateTextFields(input: Input, required: readonly string[] = []): object | undefined {
  for (const field of textFields) {
    const value = input[field];
    if (required.includes(field) && (value === undefined || value === null || (typeof value === 'string' && !value.trim()))) {
      return error('VALIDATE001', 'The value is required.', field);
    }
    if (value === undefined || value === null) continue;
    if (typeof value !== 'string' || value.includes('\0') || [...value].length > textLimits[field]) {
      return error('VALIDATE002', 'The value is invalid.', field);
    }
  }
  return undefined;
}

@ApiTags('K030415')
@ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
@UseGuards(UserTokenGuard)
@Controller('k030415')
export class K030415Controller {
  constructor(
    @Inject(K030415Repository) private readonly catalog: K030415Repository,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @Get('get')
  @ApiOperation({ summary: 'Xem chi tiết danh mục ngân hàng' })
  @ApiQuery({ name: 'tk', required: true, schema: { type: 'string', maxLength: 16 } })
  @ApiResponse({ status: 200, description: 'Chi tiết hoặc lỗi nghiệp vụ trong response.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async get(@Query() input: Input): Promise<object> {
    const validated = validateCode(input.tk, 'tk');
    if ('error' in validated) return validated.error;
    const row = await this.catalog.get(validated.value);
    return row ? ok(row) : error('VALIDATE004', 'Not found.');
  }

  @Put('search')
  @ApiOperation({
    summary: 'Tìm danh mục ngân hàng',
    description: 'Yêu cầu token đăng nhập. Tìm trên tk và ten_nh; select/sort chỉ chấp nhận cột của view; limit tối đa 1000.',
  })
  @ApiBody({ required: false, schema: { type: 'object', properties: {
    select: { type: 'string', example: 'tk,ten_nh' },
    search: { type: 'string', maxLength: 256, example: '' },
    limit: { type: 'integer', maximum: 1000, example: 10 },
    skip: { type: 'integer', maximum: 1000000, example: 0 },
    sort: { type: 'string', example: 'tk ASC, ten_nh ASC' },
  } } })
  @ApiResponse({ status: 200, description: 'Tổng số và danh sách kết quả; danh sách rỗng là kết quả hợp lệ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async search(
    @Body() body: Input | undefined,
    @Query() query: Input,
  ): Promise<object> {
    try {
      const input: CatalogSearch = { ...query, ...body };
      return ok(await this.catalog.search(input));
    } catch (cause) {
      if (cause instanceof InvalidCatalogSearch) return error('VALIDATE002', 'The value is invalid.');
      throw cause;
    }
  }

  @Post('add')
  @HttpCode(200)
  @ApiOperation({ summary: 'Thêm danh mục ngân hàng', description: 'Yêu cầu token đăng nhập; không yêu cầu quyền menu theo action.' })
  @ApiBody({ schema: { type: 'object', required: ['tk', 'tk_nh', 'ten_nh'], properties: {
    tk: { type: 'string', maxLength: 16 },
    tk_nh: { type: 'string', maxLength: 24 },
    ten_nh: { type: 'string', maxLength: 254 },
    ten_nh2: { type: 'string', maxLength: 254, nullable: true },
    tinh_thanh: { type: 'string', maxLength: 24, nullable: true },
    dien_thoai: { type: 'string', maxLength: 50, nullable: true },
    fax: { type: 'string', maxLength: 40, nullable: true },
    e_mail: { type: 'string', maxLength: 256, nullable: true },
    home_page: { type: 'string', maxLength: 32, nullable: true },
    doi_tac: { type: 'string', maxLength: 32, nullable: true },
    ma_so_thue: { type: 'string', maxLength: 18, nullable: true },
    ghi_chu: { type: 'string', maxLength: 4000, nullable: true },
  } } })
  @ApiResponse({ status: 200, description: 'Thêm thành công hoặc trả lỗi nghiệp vụ trong response.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async add(
    @Body() body: Input | undefined,
    @Query() query: Input,
    @Headers('token') token: unknown,
  ): Promise<object> {
    const input = { ...query, ...body };
    const code = validateCode(input.tk, 'tk');
    if ('error' in code) return code.error;
    const issue = validateTextFields(input, ['tk_nh', 'ten_nh']);
    if (issue) return issue;
    const actor: K030415Actor = await this.auth.authenticatedActor(token);
    const result = await this.catalog.create(code.value, input, actor);
    return result === 'success' ? ok('successful') : error('VALIDATE003', 'The value is existed.');
  }

  @Put('update')
  @ApiOperation({ summary: 'Cập nhật danh mục ngân hàng', description: 'Yêu cầu token đăng nhập; chỉ các trường được gửi mới được cập nhật.' })
  @ApiBody({ schema: { type: 'object', required: ['old_tk', 'new_tk'], properties: {
    old_tk: { type: 'string', maxLength: 16 },
    new_tk: { type: 'string', maxLength: 16 },
    tk_nh: { type: 'string', maxLength: 24, nullable: true },
    ten_nh: { type: 'string', maxLength: 254, nullable: true },
    ten_nh2: { type: 'string', maxLength: 254, nullable: true },
    tinh_thanh: { type: 'string', maxLength: 24, nullable: true },
    dien_thoai: { type: 'string', maxLength: 50, nullable: true },
    fax: { type: 'string', maxLength: 40, nullable: true },
    e_mail: { type: 'string', maxLength: 256, nullable: true },
    home_page: { type: 'string', maxLength: 32, nullable: true },
    doi_tac: { type: 'string', maxLength: 32, nullable: true },
    ma_so_thue: { type: 'string', maxLength: 18, nullable: true },
    ghi_chu: { type: 'string', maxLength: 4000, nullable: true },
  } } })
  @ApiResponse({ status: 200, description: 'Cập nhật thành công hoặc trả lỗi nghiệp vụ trong response.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async update(
    @Body() body: Input | undefined,
    @Query() query: Input,
    @Headers('token') token: unknown,
  ): Promise<object> {
    const input = { ...query, ...body };
    const oldCode = validateCode(input.old_tk, 'old_tk');
    if ('error' in oldCode) return oldCode.error;
    const newCode = validateCode(input.new_tk, 'new_tk');
    if ('error' in newCode) return newCode.error;
    const issue = validateTextFields(input);
    if (issue) return issue;
    const actor: K030415Actor = await this.auth.authenticatedActor(token);
    const result = await this.catalog.update(oldCode.value, newCode.value, input, actor);
    if (result === 'missing') return error('VALIDATE003', 'The value is not existed.');
    if (result === 'exists') return error('VALIDATE003', 'The value is existed.');
    return ok('successful');
  }

  @Delete('delete')
  @ApiOperation({ summary: 'Xóa danh mục ngân hàng', description: 'Yêu cầu token đăng nhập; chặn xóa nếu còn tham chiếu.' })
  @ApiBody({ schema: { type: 'object', required: ['tk'], properties: { tk: { type: 'string', maxLength: 16 } } } })
  @ApiResponse({ status: 200, description: 'Xóa thành công hoặc trả ACTION003 trong response.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async delete(
    @Body() body: Input | undefined,
    @Query() query: Input,
    @Headers('token') token: unknown,
  ): Promise<object> {
    const input = { ...query, ...body };
    const code = validateCode(input.tk, 'tk');
    if ('error' in code) return code.error;
    const actor: K030415Actor = await this.auth.authenticatedActor(token);
    const result = await this.catalog.delete(code.value, actor);
    return result === 'success' ? ok('successful') : error('ACTION003', 'Do not delete successful.');
  }
}
