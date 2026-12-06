import { BadRequestException, Body, Controller, Headers, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { MenuPermissionAction, MenuPermissionService } from '../../auth/menu-permission.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { ExchangePeriod, K020425Repository } from './k020425.repository';

type Input = Record<string, unknown>;
const ok = (data: unknown) => ({ code:200,message:'',data });
const invalid = (field: string, required = false): never => {
  throw new BadRequestException({ code:required?'VALIDATE001':'VALIDATE002',
    message:required?'The value is required.':'The value is invalid.',field,data:null });
};

function integer(value: unknown, field: string, max: number): number {
  if ((typeof value !== 'number' && typeof value !== 'string') || !/^\d+$/.test(String(value))
    || Number(value)<1 || Number(value)>max) return invalid(field);
  return Number(value);
}
function parsePeriod(input: Input): ExchangePeriod {
  const now = new Date();
  const unit = input.ma_dvcs ?? '';
  if (typeof unit !== 'string' || unit.length>64 || unit.includes('\0')) return invalid('ma_dvcs');
  return { year:integer(input.year ?? now.getFullYear(),'year',9999),
    period:integer(input.period ?? now.getMonth()+1,'period',12),unit };
}
function ids(input: Input): number[] {
  if (input.str_id == null || input.str_id==='') return invalid('str_id',true);
  if (typeof input.str_id !== 'string' || input.str_id.length>11000) return invalid('str_id');
  const raw = input.str_id.split(',');
  if (raw.length>1000) return invalid('str_id');
  return [...new Set(raw.map(id=>integer(id.trim(),'str_id',2147483647)))];
}

@ApiTags('K020425')
@ApiHeader({ name:'token',required:true })
@UseGuards(UserTokenGuard)
@Controller('k020425')
export class K020425Controller {
  constructor(
    @Inject(K020425Repository) private readonly repository: K020425Repository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService,
  ) {}

  private async authorize(token: unknown, action: MenuPermissionAction) {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor,'02.04.25',action);
    return actor;
  }

  @Put('master')
  async master(@Body() body: Input,@Query() query: Input,@Headers('token') token: unknown) {
    const actor = await this.authorize(token,'read');
    return ok({ rows:await this.repository.master(parsePeriod({ ...query,...body }),actor) });
  }

  @Put('detail')
  async detail(@Body() body: Input,@Query() query: Input,@Headers('token') token: unknown) {
    const actor = await this.authorize(token,'read');
    return ok({ rows:await this.repository.details(parsePeriod({ ...query,...body }),actor) });
  }

  @Put('check-allocation')
  async check(@Body() body: Input,@Query() query: Input,@Headers('token') token: unknown) {
    const actor = await this.authorize(token,'read');
    const input = { ...query,...body };
    return ok({ calculated:await this.repository.check(parsePeriod(input),ids(input),actor) });
  }

  @Put('calculate-allocation')
  async calculate(@Body() body: Input, @Query() query: Input, @Headers('token') token: unknown) {
    const actor = await this.authorize(token, 'edit');
    const input = { ...query, ...body };
    const period = parsePeriod(input);
    const book = input.ma_qs ?? '';
    if (!period.unit.trim()) return invalid('ma_dvcs', true);
    if (typeof book !== 'string' || book.length > 16 || book.includes('\0')) return invalid('ma_qs');
    if (input.ma_ct != null && input.ma_ct !== '' && input.ma_ct !== 'PK8') return invalid('ma_ct');
    if (!await this.repository.calculate(period, ids(input), book, actor)) {
      throw new BadRequestException({ code: 'ACTION004', message: 'Do not calculate successful.', data: null });
    }
    return ok('successful');
  }

  @Put('delete-allocation')
  async delete(@Body() body: Input,@Query() query: Input,@Headers('token') token: unknown) {
    const actor = await this.authorize(token,'delete');
    const input = { ...query,...body };
    if (!await this.repository.delete(parsePeriod(input),ids(input),actor)) {
      throw new BadRequestException({ code:'ACTION003',message:'Do not delete successful.',data:null });
    }
    return ok('successful');
  }
}
