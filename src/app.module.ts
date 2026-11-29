import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { AuthRepository } from './auth/auth.repository';
import { DatabaseService } from './database/database.service';
import { UserTokenGuard } from './auth/user-token.guard';
import { RatesController } from './system/rates.controller';
import { RatesRepository } from './system/rates.repository';
import { CurrencyController } from './catalog/currency.controller';
import { CurrencyRepository } from './catalog/currency.repository';
import { CurrencyDropdownController } from './catalog/currency-dropdown.controller';
import { UnitController } from './catalog/unit.controller';
import { UnitRepository } from './catalog/unit.repository';

@Module({ controllers: [HealthController, AuthController, RatesController, CurrencyController, CurrencyDropdownController, UnitController], providers: [AuthService, AuthRepository, DatabaseService, UserTokenGuard, RatesRepository, CurrencyRepository, UnitRepository] })
export class AppModule {}
