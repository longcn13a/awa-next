import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Inject, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { MenuPermissionAction, MenuPermissionService } from '../../auth/menu-permission.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { K020140Repository } from './k020140.repository';

type Input = Record<string, unknown>;
const ok = (data: unknown) => ({ code: 200, message: '', data });

function failure(code: string,message: string,field?: string): never {
  throw new BadRequestException({ code,message,data:null,...(field ? { field } : {}) });
}

function checkedText(value: unknown, field: string, max: number, required = false): string {
  if (value === '' || value == null) {
    if (required) failure('VALIDATE001','The value is required.',field);
    return '';
  }
  if (typeof value !== 'string' || value.length > max || value.includes('\0') || (required && !value.trim())) {
    return failure('VALIDATE002','The value is invalid.',field);
  }
  return value;
}

function checkedInt(value: unknown, field: string, min: number, max: number): number {
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^\d+$/.test(String(value))
      || Number(value)<min || Number(value)>max) return failure('VALIDATE002','The value is invalid.',field);
  return Number(value);
}

function decimal(value: unknown, field: string): string {
  const raw = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  if (!/^-?\d{1,14}(?:\.\d{1,12})?$/.test(raw) ||
      (typeof value === 'number' && Math.abs(value)>Number.MAX_SAFE_INTEGER)) {
    return failure('VALIDATE002','The value is invalid.',field);
  }
  return raw;
}

function keys(input: Input): string[] {
  const ids = checkedText(input.str_stt_rec,'str_stt_rec',6500,true).split(',').map(id=>id.trim());
  if (ids.length>100 || ids.some(id=>!id || id.length>64) || new Set(ids.map(id=>id.toLowerCase())).size!==ids.length) {
    failure('VALIDATE002','The value is invalid.','str_stt_rec');
  }
  return ids;
}

function normalize(input: Input) {
  const fields: Record<string,string|number|null> = {};
  const textFields = ['ma_dvcs','ma_qs','so_ct','ten_bt','tk_no','doi_tuong','ma_dt','cach_pb',
    'cach_hs','ds_tk_no','ds_tk_co','trang_thai','stt_rec'];
  for (const name of textFields) if (Object.hasOwn(input,name)) fields[name] = checkedText(input[name],name,255);
  if (input.tien_pb != null) fields.tien_pb = decimal(input.tien_pb,'tien_pb');
  if (input.stt != null) fields.stt = checkedInt(input.stt,'stt',0,999);
  if (input.ngay_ct != null && input.ngay_ct !== '') {
    const date = checkedText(input.ngay_ct,'ngay_ct',35);
    if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/.test(date) ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date.slice(0,10)) {
      failure('VALIDATE002','The value is invalid.','ngay_ct');
    }
    fields.ngay_ct = date;
  }
  let detail: unknown = [];
  if (input.Detail != null && input.Detail !== '') {
    const raw = checkedText(input.Detail,'Detail',1000000);
    try { detail = JSON.parse(raw); } catch { failure('VALIDATE002','The value is invalid.','Detail'); }
  }
  if (!Array.isArray(detail) || detail.length>9999) return failure('VALIDATE002','The value is invalid.','Detail');
  const details = detail.map((row: unknown) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return failure('VALIDATE002','The value is invalid.','Detail');
    const item = row as Input;
    const result: Record<string,string> = {};
    for (const field of ['tk_no','tk_co','ma_bpht','ma_vv','ma_phi','ma_sp','ma_hd','ma_hdm','ma_td','ma_td2',
      'ma_td3','ds_tk_hs_no','ds_tk_hs_co']) result[field] = checkedText(item[field],field,255);
    result.he_so = decimal(item.he_so ?? 0,'he_so');
    return result;
  });
  return { fields,details };
}

@ApiTags('K020140')
@ApiHeader({ name:'token',required:true })
@UseGuards(UserTokenGuard)
@Controller('k020140')
export class K020140Controller {
  constructor(
    @Inject(K020140Repository) private readonly repository: K020140Repository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService,
  ) {}

  private async authorize(token: unknown,action: MenuPermissionAction) {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor,'02.01.40',action);
    return actor;
  }

  @Get('get')
  async get(@Query() query: Input,@Headers('token') token: unknown) {
    const actor = await this.authorize(token,'read');
    const data = await this.repository.get(checkedText(query.stt_rec,'stt_rec',64,true),actor.user_id);
    return data ? ok(data) : failure('VALIDATE004','Not found.');
  }

  @Put('detail')
  async detail(@Body() body: Input,@Query() query: Input,@Headers('token') token: unknown) {
    const actor = await this.authorize(token,'read');
    const input = { ...query,...body };
    if (checkedInt(input.is_copy ?? 0,'is_copy',0,1) === 1) {
      await this.permissions.require(actor,'02.01.40','add');
      const now = new Date();
      await this.repository.master(checkedInt(input.year ?? now.getFullYear(),'year',1,9999),
        checkedInt(input.period ?? now.getMonth()+1,'period',1,12),checkedText(input.ma_dvcs,'ma_dvcs',64),true,actor);
    }
    return ok({ rows:await this.repository.details(checkedText(input.stt_rec,'stt_rec',64,true),actor.user_id) });
  }

  @Put('master')
  async master(@Body() body: Input,@Query() query: Input,@Headers('token') token: unknown) {
    const actor = await this.authorize(token,'read');
    const input = { ...query,...body };
    const now = new Date();
    const copy = checkedInt(input.is_copy ?? 0,'is_copy',0,1) === 1;
    if (copy) await this.permissions.require(actor,'02.01.40','add');
    const rows = await this.repository.master(checkedInt(input.year ?? now.getFullYear(),'year',1,9999),
      checkedInt(input.period ?? now.getMonth()+1,'period',1,12),checkedText(input.ma_dvcs,'ma_dvcs',64),copy,actor);
    return ok({ rows });
  }

  @Put('check-allocation')
  async check(@Body() body: Input,@Query() query: Input,@Headers('token') token: unknown) {
    const actor = await this.authorize(token,'read');
    return ok({ calculated:await this.repository.check(keys({ ...query,...body }),actor) });
  }

  @Put('delete-allocation')
  async deleteAllocation(@Body() body: Input,@Query() query: Input,@Headers('token') token: unknown) {
    const actor = await this.authorize(token,'delete');
    if (!await this.repository.deleteAllocation(keys({ ...query,...body }),actor)) return failure('ACTION003','Do not delete successful.');
    return ok('successful');
  }

  @Put('calculate-allocation')
  async calculate(@Body() body: Input,@Query() query: Input,@Headers('token') token: unknown) {
    const actor = await this.authorize(token,'edit');
    if (!await this.repository.calculate(keys({ ...query,...body }),actor)) return failure('ACTION004','Do not handle successful.');
    return ok('successful');
  }

  @Post('add') @HttpCode(200)
  async add(@Body() body: Input,@Query() query: Input,@Headers('token') token: unknown) {
    const actor = await this.authorize(token,'add');
    const { fields,details } = normalize({ ...query,...body });
    delete fields.stt_rec;
    const status = await this.repository.save(null,fields,details,actor);
    if (status === 'duplicate') return failure('VALIDATE003','The value is not existed.');
    if (status !== 'successful') return failure('ACTION001','Do not add successful.');
    return ok(status);
  }

  @Put('update')
  async update(@Body() body: Input,@Query() query: Input,@Headers('token') token: unknown) {
    const actor = await this.authorize(token,'edit');
    const input = { ...query,...body };
    const id = checkedText(input.stt_rec,'stt_rec',64,true);
    const { fields,details } = normalize(input);
    const status = await this.repository.save(id,fields,details,actor);
    if (status === 'duplicate') return failure('VALIDATE003','The value is not existed.');
    if (status === 'used') return failure('VALIDATE005','The accounting date must be after the book closing date.');
    if (status !== 'successful') return failure('ACTION002','Do not edit successful.');
    return ok(status);
  }

  @Delete('delete')
  async delete(@Body() body: Input,@Query() query: Input,@Headers('token') token: unknown) {
    const actor = await this.authorize(token,'delete');
    const input = { ...query,...body };
    const status = await this.repository.delete(checkedText(input.stt_rec,'stt_rec',64,true),actor);
    if (status === 'used') return failure('VALIDATE005','The accounting date must be after the book closing date.');
    if (status !== 'deleted') return failure('ACTION003','Do not delete successful.');
    return ok('successful');
  }
}
