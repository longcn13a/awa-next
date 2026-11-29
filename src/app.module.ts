import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { AuthRepository } from './auth/auth.repository';
import { DatabaseService } from './database/database.service';
import { UserTokenGuard } from './auth/user-token.guard';
import { RatesController } from './system/rates.controller';
import { RatesRepository } from './system/rates.repository';
import { CurrencyController } from './catalog/currency/currency.controller';
import { CurrencyRepository } from './catalog/currency/currency.repository';
import { CurrencyDropdownController } from './catalog/currency/currency-dropdown.controller';
import { UnitController } from './catalog/unit/unit.controller';
import { UnitRepository } from './catalog/unit/unit.repository';
import { DropdownController } from './catalog/dropdown/dropdown.controller';
import { UnitOfMeasureRepository } from './catalog/dropdown/unit-of-measure.repository';
import { GroupAndExpenseRepository } from './catalog/dropdown/group-and-expense.repository';
import { SimpleDropdownRepository } from './catalog/dropdown/simple-dropdown.repository';
import { ScopedDropdownController } from './catalog/dropdown/scoped-dropdown.controller';
import { ScopedDropdownRepository } from './catalog/dropdown/scoped-dropdown.repository';
import { ProceduralDropdownRepository } from './catalog/dropdown/procedural-dropdown.repository';

@Module({ controllers: [HealthController, AuthController, RatesController, CurrencyController, CurrencyDropdownController, UnitController, DropdownController, ScopedDropdownController], providers: [AuthService, AuthRepository, DatabaseService, UserTokenGuard, RatesRepository, CurrencyRepository, UnitRepository, UnitOfMeasureRepository, GroupAndExpenseRepository, SimpleDropdownRepository, ScopedDropdownRepository, ProceduralDropdownRepository] })
export class AppModule {}
