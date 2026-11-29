import { CanActivate, ExecutionContext, HttpException, Inject, Injectable } from '@nestjs/common';
import { AuthService } from './auth.service';

@Injectable()
export class UserTokenGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ headers: { token?: unknown } }>();
    const failure = await this.auth.authorizeUser(request.headers.token);
    if (failure) throw new HttpException(failure, 200);
    return true;
  }
}
