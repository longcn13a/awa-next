import { Body, Controller, Headers, Inject, Put, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { MenuPermissionService } from '../../auth/menu-permission.service';
import { UserTokenGuard } from '../../auth/user-token.guard';
import { K020110CalculationRepository } from './k020110-calculation.repository';
import { parseAllocation } from './k020110-input';

@ApiTags('K020110')
@ApiHeader({ name: 'token', required: true })
@UseGuards(UserTokenGuard)
@Controller('k020110')
export class K020110CalculateController {
  constructor(
    @Inject(K020110CalculationRepository) private readonly calculation: K020110CalculationRepository,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService,
  ) {}

  @Put('calculate-allocation')
  async calculate(@Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>,
    @Headers('token') token: unknown): Promise<object> {
    const actor = await this.auth.authenticatedActor(token);
    await this.permissions.require(actor, '02.01.10', 'edit');
    const { book, rows } = parseAllocation({ ...query, ...body });
    await this.calculation.calculate(book, rows, actor);
    return { code: 200, message: '', data: 'successful' };
  }
}
