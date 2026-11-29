import { Body, Controller, Get, Headers, Inject, Put, Query } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller()
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Get('auth/get-token')
  getToken(@Headers('secret') secret: unknown): Promise<object> { return this.auth.getToken(secret); }

  @Put('auth/check-token')
  checkToken(@Headers('secret') secret: unknown, @Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    return this.auth.checkToken(secret, { ...query, ...body }.token);
  }

  @Put('user/login')
  login(@Headers('token') token: unknown, @Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    return this.auth.login(token, { ...query, ...body });
  }
}
