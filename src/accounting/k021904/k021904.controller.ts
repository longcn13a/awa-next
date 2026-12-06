import { Body, Controller, Headers, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { MenuPermissionService } from '../../auth/menu-permission.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { InvalidCatalogSearch } from '../../catalog/shared/search-options';
import { K021904Repository } from './k021904.repository';

type Input = Record<string, unknown>;

@ApiTags('K021904')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k021904')
export class K021904Controller {
  constructor(
    @Inject(K021904Repository) private readonly groups: K021904Repository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService,
  ) {}

  @Put('search')
  async search(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    await this.permissions.require(await this.auth.authenticatedActor(token), '02.19.04', 'read');
    try {
      return { code: 200, message: '', data: await this.groups.search({ ...query, ...body }) };
    } catch (cause) {
      if (cause instanceof InvalidCatalogSearch) return { code: 'VALIDATE002', message: 'The value is invalid.', data: null };
      throw cause;
    }
  }

  @Put('update')
  async update(@Body() body: Input | undefined, @Query() query: Input, @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, '02.19.04', 'edit');
    const input = { ...query, ...body };
    for (const field of ['ma_nh', 'ten_nh', 'ten_nh2']) {
      const value = input[field];
      if (field !== 'ten_nh2' && (value == null || (typeof value === 'string' && !value.trim()))) {
        return { code: 'VALIDATE001', message: 'The value is required.', field, data: null };
      }
      if (value != null && (typeof value !== 'string' || value.includes('\0') || value.length > (field === 'ma_nh' ? 64 : 512))) {
        return { code: 'VALIDATE002', message: 'The value is invalid.', field, data: null };
      }
    }
    const updated = await this.groups.update(input.ma_nh as string, input.ten_nh as string,
      input.ten_nh2 as string | null | undefined, actor.user_name);
    return updated ? { code: 200, message: '', data: 'successful' }
      : { code: 'ACTION002', message: 'Do not edit successful.', data: null };
  }
}
