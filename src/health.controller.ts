import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { DatabaseService } from './database/database.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}
  @Get('live')
  @ApiOperation({ summary: 'Kiểm tra tiến trình HTTP' })
  @ApiOkResponse({ schema: { type: 'object', properties: { status: { type: 'string', example: 'ok' } }, required: ['status'] } })
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Kiểm tra kết nối PostgreSQL' })
  @ApiOkResponse({ description: 'Có thể thực hiện truy vấn PostgreSQL đơn giản.' })
  @ApiResponse({ status: 503, description: 'Database chưa cấu hình hoặc không khả dụng.' })
  async ready(): Promise<{ status: 'ok' }> {
    await this.database.query('SELECT 1', []);
    return { status: 'ok' };
  }
}
