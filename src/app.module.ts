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
import { DropdownController } from './catalog/dropdown.controller';
import { UnitOfMeasureRepository } from './catalog/unit-of-measure.repository';
import { GroupAndExpenseRepository } from './catalog/group-and-expense.repository';
import { SimpleDropdownRepository } from './catalog/simple-dropdown.repository';
import { ScopedDropdownController } from './catalog/scoped-dropdown.controller';
import { ScopedDropdownRepository } from './catalog/scoped-dropdown.repository';
import { ProceduralDropdownRepository } from './catalog/procedural-dropdown.repository';

@Module({ controllers: [HealthController, AuthController, RatesController, CurrencyController, CurrencyDropdownController, UnitController, DropdownController, ScopedDropdownController], providers: [AuthService, AuthRepository, DatabaseService, UserTokenGuard, RatesRepository, CurrencyRepository, UnitRepository, UnitOfMeasureRepository, GroupAndExpenseRepository, SimpleDropdownRepository, ScopedDropdownRepository, ProceduralDropdownRepository] })
export class AppModule {}
