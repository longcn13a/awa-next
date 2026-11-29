import { Body, Controller, Get, Headers, Inject, Put, Query } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';

@ApiTags('Authentication')
@Controller()
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Get('auth/get-token')
  @ApiOperation({ summary: 'Cấp token khởi tạo', description: 'Cần secret tương thích với backend cũ. Lỗi nghiệp vụ trả HTTP 200 với code khác 200.' })
  @ApiHeader({ name: 'secret', required: true, description: 'Secret xác thực; cấu hình trong môi trường Postman, không ghi vào collection.' })
  @ApiResponse({ status: 200, description: 'Token khởi tạo hoặc lỗi nghiệp vụ.' })
  @ApiResponse({ status: 503, description: 'Chưa cấu hình auth hoặc database không khả dụng.' })
  getToken(@Headers('secret') secret: unknown): Promise<object> { return this.auth.getToken(secret); }

  @Put('auth/check-token')
  @ApiOperation({ summary: 'Kiểm tra và làm mới token', description: 'Token có thể truyền trong JSON body hoặc query. Phiên phải còn hạn; token mới không vượt quá hạn phiên.' })
  @ApiHeader({ name: 'secret', required: true, description: 'Secret xác thực.' })
  @ApiQuery({ name: 'token', required: false, type: String, description: 'Thay cho token trong body.' })
  @ApiBody({ required: false, schema: { type: 'object', properties: { token: { type: 'string', example: '{{token}}' } } } })
  @ApiResponse({ status: 200, description: 'Token mới trong data.token hoặc lỗi nghiệp vụ.' })
  @ApiResponse({ status: 503, description: 'Chưa cấu hình auth hoặc database không khả dụng.' })
  checkToken(@Headers('secret') secret: unknown, @Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    return this.auth.checkToken(secret, { ...query, ...body }.token);
  }

  @Put('auth/logout')
  @ApiOperation({ summary: 'Thu hồi phiên hiện tại', description: 'Thu hồi phiên tương ứng token; các token cùng phiên không còn dùng được.' })
  @ApiHeader({ name: 'token', required: true, description: 'Token của phiên cần thu hồi.' })
  @ApiResponse({ status: 200, description: 'Thu hồi thành công hoặc lỗi nghiệp vụ.' })
  @ApiResponse({ status: 503, description: 'Chưa cấu hình auth hoặc database không khả dụng.' })
  logout(@Headers('token') token: unknown): Promise<object> { return this.auth.logout(token); }

  @Put('user/login')
  @ApiOperation({ summary: 'Đăng nhập', description: 'Nhận token khởi tạo trong header. Tham số có thể truyền trong JSON body hoặc query.' })
  @ApiHeader({ name: 'token', required: true, description: 'Token khởi tạo từ get-token.' })
  @ApiQuery({ name: 'username', required: false, type: String, description: 'Thay cho username trong body.' })
  @ApiQuery({ name: 'password', required: false, type: String, description: 'Thay cho password trong body; ưu tiên body qua HTTPS.' })
  @ApiQuery({ name: 'division', required: false, type: String, description: 'Thay cho division trong body.' })
  @ApiBody({ required: false, schema: { type: 'object', properties: { username: { type: 'string', example: '{{username}}' }, password: { type: 'string', format: 'password', example: '{{password}}' }, division: { type: 'string', example: '{{division}}' } } } })
  @ApiResponse({ status: 200, description: 'Thông tin người dùng và token trong data hoặc lỗi nghiệp vụ.' })
  @ApiResponse({ status: 503, description: 'Chưa cấu hình auth hoặc database không khả dụng.' })
  login(@Headers('token') token: unknown, @Body() body: Record<string, unknown> | undefined, @Query() query: Record<string, unknown>): Promise<object> {
    return this.auth.login(token, { ...query, ...body });
  }
}
