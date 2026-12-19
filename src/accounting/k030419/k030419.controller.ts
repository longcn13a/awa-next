import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { CatalogSearch, InvalidCatalogSearch } from '../../catalog/shared/search-options';
import { K030419Actor, K030419Repository } from './k030419.repository';

type Input = Record<string, unknown>;
const ok = (data: unknown): object => ({ code: 200, message: '', data });
const error = (code: string, message: string, field?: string): object => ({ code, message, data: null, ...(field && { field }) });
const badRequest = (response: object): never => { throw new BadRequestException(response); };
const enumFields: Record<string, readonly string[]> = { chktype: ['1', '2'], warning: ['0', '1', '2'] };

function validateCode(value: unknown, field: string, maxLength = 16): { value: string } | { error: object } {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) {
    return { error: error('VALIDATE001', 'The value is required.', field) };
  }
  if (typeof value !== 'string' || value.includes('\0') || [...value].length > maxLength) {
    return { error: error('VALIDATE002', 'The value is invalid.', field) };
  }
  return { value };
}

function validateFields(input: Input): object | undefined {
  for (const [field, values] of Object.entries(enumFields)) {
    const value = input[field];
    if (value !== undefined && value !== null && !values.includes(String(value))) {
      return error('VALIDATE002', 'The value is invalid.', field);
    }
  }
  if (input.ma_nt !== undefined && input.ma_nt !== null && typeof input.ma_nt !== 'string') {
    return error('VALIDATE002', 'The value is invalid.', 'ma_nt');
  }
  if (input.tien_min !== undefined && input.tien_min !== null) {
    const value = input.tien_min;
    if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '' || !Number.isFinite(Number(value))) {
      return error('VALIDATE002', 'The value is invalid.', 'tien_min');
    }
  }
  return undefined;
}

@ApiTags('K030419')
@ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
@UseGuards(UserTokenGuard)
@Controller('k030419')
export class K030419Controller {
  constructor(
    @Inject(K030419Repository) private readonly catalog: K030419Repository,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @Get('get')
  @ApiOperation({ summary: 'Xem chi tiết danh mục kiểm tra tài khoản' })
  @ApiQuery({ name: 'tk', required: true, schema: { type: 'string', maxLength: 16 } })
  @ApiResponse({ status: 200, description: 'Chi tiết hoặc lỗi nghiệp vụ trong response.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async get(@Query() input: Input): Promise<object> {
    const validated = validateCode(input.tk, 'tk');
    if ('error' in validated) return badRequest(validated.error);
    const row = await this.catalog.get(validated.value);
    return row ? ok(row) : badRequest(error('VALIDATE004', 'Not found.'));
  }

  @Put('search')
  @ApiOperation({
    summary: 'Tìm danh mục kiểm tra tài khoản',
    description: 'Tìm trên tk; select/sort chỉ chấp nhận cột đã biết của view; limit tối đa 1000.',
  })
  @ApiBody({ required: false, schema: { type: 'object', properties: {
    select: { type: 'string', example: 'tk,chktype,warning' },
    search: { type: 'string', maxLength: 256, example: '' },
    limit: { type: 'integer', maximum: 1000, example: 10 },
    skip: { type: 'integer', maximum: 1000000, example: 0 },
    sort: { type: 'string', example: 'tk ASC' },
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
  @ApiOperation({ summary: 'Thêm danh mục kiểm tra tài khoản', description: 'Yêu cầu token đăng nhập.' })
  @ApiBody({ schema: { type: 'object', required: ['tk'], properties: {
    tk: { type: 'string', maxLength: 16 },
    chktype: { type: 'string', enum: ['1', '2'] },
    warning: { type: 'string', enum: ['0', '1', '2'] },
    tien_min: { type: 'number' },
    ma_nt: { type: 'string' },
  } } })
  @ApiResponse({ status: 200, description: 'Thêm thành công hoặc trả lỗi nghiệp vụ trong response.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async add(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body };
    const code = validateCode(input.tk, 'tk');
    if ('error' in code) return badRequest(code.error);
    const issue = validateFields(input);
    if (issue) return badRequest(issue);
    const actor: K030419Actor = await this.auth.authenticatedActor(token);
    const result = await this.catalog.create(code.value, input, actor);
    return result === 'success' ? ok('successful') : badRequest(error('VALIDATE003', 'The value is existed.'));
  }

  @Put('update')
  @ApiOperation({ summary: 'Cập nhật danh mục kiểm tra tài khoản', description: 'Yêu cầu token đăng nhập.' })
  @ApiBody({ schema: { type: 'object', required: ['old_tk', 'new_tk'], properties: {
    old_tk: { type: 'string', maxLength: 16 },
    new_tk: { type: 'string', maxLength: 16 },
    chktype: { type: 'string', enum: ['1', '2'] },
    warning: { type: 'string', enum: ['0', '1', '2'] },
    tien_min: { type: 'number' },
    ma_nt: { type: 'string' },
  } } })
  @ApiResponse({ status: 200, description: 'Cập nhật thành công hoặc trả lỗi nghiệp vụ trong response.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async update(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body };
    const oldCode = validateCode(input.old_tk, 'old_tk');
    if ('error' in oldCode) return badRequest(oldCode.error);
    const newCode = validateCode(input.new_tk, 'new_tk');
    if ('error' in newCode) return badRequest(newCode.error);
    const issue = validateFields(input);
    if (issue) return badRequest(issue);
    const actor: K030419Actor = await this.auth.authenticatedActor(token);
    const result = await this.catalog.update(oldCode.value, newCode.value, input, actor);
    if (result === 'missing') return badRequest(error('VALIDATE003', 'The value is not existed.'));
    if (result === 'exists') return badRequest(error('VALIDATE003', 'The value is existed.'));
    return ok('successful');
  }

  @Delete('delete')
  @HttpCode(200)
  @ApiOperation({ summary: 'Xóa danh mục kiểm tra tài khoản', description: 'Chặn xóa nếu còn tham chiếu theo cấu hình danh mục.' })
  @ApiBody({ schema: { type: 'object', required: ['tk'], properties: { tk: { type: 'string', maxLength: 50 } } } })
  @ApiResponse({ status: 200, description: 'Xóa thành công hoặc trả ACTION003 trong response.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async delete(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body };
    const code = validateCode(input.tk, 'tk', 50);
    if ('error' in code) return badRequest(code.error);
    const actor: K030419Actor = await this.auth.authenticatedActor(token);
    const result = await this.catalog.delete(code.value, actor);
    return result === 'success' ? ok('successful') : badRequest(error('ACTION003', 'Do not delete successful.'));
  }
}
