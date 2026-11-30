import { Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { AuthService } from '../../auth/auth.service';
import { InvalidCatalogSearch } from '../shared/search-options';
import { UnitRepository } from './unit.repository';

@ApiTags('Units')
@Controller('k012051')
export class UnitController {
  constructor(@Inject(UnitRepository) private readonly units: UnitRepository, @Inject(AuthService) private readonly auth: AuthService) {}

  private validate(input: Record<string, unknown>, fields = false, maxLength = true, checkStatus = false): object | undefined {
    const value = input.ma_dvcs;
    if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return { code: 'VALIDATE001', message: 'The value is required.', field: 'ma_dvcs', data: null };
    if (typeof value !== 'string') return { code: 'VALIDATE002', message: 'The value is invalid.', field: 'ma_dvcs', data: null };
    if (maxLength && value.length > 16) return { code: 'VALIDATE002', message: 'The value is invalid.', field: 'ma_dvcs', max: 16, actual: value.length, data: null };
    if (fields) {
      for (const field of ['ten_dvcs', 'ten_dvcs2']) if (input[field] !== undefined && input[field] !== null && typeof input[field] !== 'string') return { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null };
      const status = input.status;
      if (checkStatus && status !== undefined && status !== null && status !== '' && status !== 0 && status !== 1 && status !== '0' && status !== '1') return { code: 'VALIDATE002', message: 'The value is invalid.', field: 'status', value: status, expected: [0, 1], data: null };
    }
    return undefined;
  }

  private response(data: unknown): object { return { code: 200, message: '', data }; }
  private missing(): object { return { code: 'VALIDATE003', message: 'The value is not existed.', data: null }; }

  @Put('replace-unit')
  @UseGuards(UserTokenGuard)
  @ApiOperation({ summary: 'Đổi mã đơn vị' })
  @ApiHeader({ name: 'token', required: true })
  @ApiBody({ schema: { type: 'object', required: ['old_ma_dvcs', 'new_ma_dvcs'], properties: { old_ma_dvcs: { type: 'string', maxLength: 16 }, new_ma_dvcs: { type: 'string', maxLength: 16 } } } })
  async replace(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    const input = { ...query, ...body };
    for (const field of ['old_ma_dvcs', 'new_ma_dvcs']) {
      const value = input[field];
      if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return { code: 'VALIDATE001', message: 'The value is required.', field, data: null };
      if (typeof value !== 'string') return { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null };
      if (value.length > 16) return { code: 'VALIDATE002', message: 'The value is invalid.', field, max: 16, actual: value.length, data: null };
    }
    await this.units.replace(input.old_ma_dvcs as string, input.new_ma_dvcs as string);
    return this.response('successful');
  }

  @Get('unit')
  @UseGuards(UserTokenGuard)
  @ApiOperation({ summary: 'Xem chi tiết đơn vị' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_dvcs', required: true })
  async detail(@Query() input: Record<string, unknown>): Promise<object> {
    const error = this.validate(input, false, false); if (error) return error;
    const row = await this.units.detail(input.ma_dvcs as string);
    return row ? this.response(row) : { code: 'VALIDATE004', message: 'Not found.', data: null };
  }

  @Post('unit')
  @HttpCode(200)
  @UseGuards(UserTokenGuard)
  @ApiOperation({ summary: 'Thêm đơn vị' })
  @ApiHeader({ name: 'token', required: true })
  @ApiBody({ schema: { type: 'object', required: ['ma_dvcs'], properties: { ma_dvcs: { type: 'string', maxLength: 16 }, ten_dvcs: { type: 'string', nullable: true }, ten_dvcs2: { type: 'string', nullable: true } } } })
  async create(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body }; const error = this.validate(input, true); if (error) return error;
    const actor = await this.auth.authenticatedActor(token);
    return await this.units.create(input, actor) ? this.response('successful') : { code: 'VALIDATE003', message: 'The value is existed.', data: null };
  }

  @Put('unit')
  @UseGuards(UserTokenGuard)
  @ApiOperation({ summary: 'Cập nhật đơn vị' })
  @ApiHeader({ name: 'token', required: true })
  @ApiBody({ schema: { type: 'object', required: ['ma_dvcs'], properties: { ma_dvcs: { type: 'string', maxLength: 16 }, ten_dvcs: { type: 'string', nullable: true }, ten_dvcs2: { type: 'string', nullable: true }, status: { type: 'string', enum: ['0', '1'] } } } })
  async update(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body }; const error = this.validate(input, true, true, true); if (error) return error;
    const actor = await this.auth.authenticatedActor(token);
    return await this.units.update(input, actor) ? this.response('successful') : this.missing();
  }

  @Delete('unit')
  @UseGuards(UserTokenGuard)
  @ApiOperation({ summary: 'Xóa đơn vị' })
  @ApiHeader({ name: 'token', required: true })
  @ApiQuery({ name: 'ma_dvcs', required: true })
  async remove(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>, @Headers('token') token: unknown): Promise<object> {
    const input = { ...query, ...body }; const error = this.validate(input); if (error) return error;
    const actor = await this.auth.authenticatedActor(token);
    const result = await this.units.remove(input.ma_dvcs as string, actor);
    return result === 'success' ? this.response('successful') : result === 'missing' ? this.missing() : { code: 'ACTION005', message: 'Already in use, you cannot delete.', data: null };
  }

  @Put('unit-list')
  @UseGuards(UserTokenGuard)
  @ApiOperation({ summary: 'Tìm danh mục đơn vị', description: 'Tạm thời người đã đăng nhập được xem tất cả đơn vị. select/sort chỉ nhận cột được phép; limit tối đa 1000.' })
  @ApiHeader({ name: 'token', required: true, description: 'Token sau đăng nhập.' })
  @ApiBody({ required: false, schema: { type: 'object', properties: { select: { type: 'string', example: 'ma_dvcs,ten_dvcs' }, search: { type: 'string', example: '' }, limit: { type: 'integer', example: 10 }, skip: { type: 'integer', example: 0 }, sort: { type: 'string', example: 'ten_dvcs ASC' } } } })
  @ApiResponse({ status: 200, description: 'Tổng số và danh sách hoặc lỗi nghiệp vụ.' })
  @ApiResponse({ status: 503, description: 'Database không khả dụng.' })
  async search(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    try {
      return { code: 200, message: '', data: await this.units.search({ ...query, ...body }) };
    } catch (cause) {
      if (cause instanceof InvalidCatalogSearch) return { code: 'SYS051', message: 'The query to DB fail.', data: null };
      throw cause;
    }
  }
}
