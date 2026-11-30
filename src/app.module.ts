import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { AuthRepository } from './auth/auth.repository';
import { DatabaseService } from './database/database.service';
import { UserTokenGuard } from './auth/user-token.guard';
import { RatesController } from './system/rates.controller';
import { RatesRepository } from './system/rates.repository';
import { AccountingPeriodController } from './system/accounting-period.controller';
import { AccountingPeriodRepository } from './system/accounting-period.repository';
import { SystemConfigController } from './system/system-config.controller';
import { SystemConfigRepository } from './system/system-config.repository';
import { MethodCatalogController } from './system/method-catalog.controller';
import { MethodCatalogRepository } from './system/method-catalog.repository';
import { VoucherSetupController } from './system/voucher-setup.controller';
import { VoucherSetupRepository } from './system/voucher-setup.repository';
import { AdministrationController } from './system/administration.controller';
import { AdministrationRepository } from './system/administration.repository';
import { CurrencyController } from './catalog/currency/currency.controller';
import { CurrencyRepository } from './catalog/currency/currency.repository';
import { ExchangeRateController } from './catalog/currency/exchange-rate.controller';
import { ExchangeRateRepository } from './catalog/currency/exchange-rate.repository';
import { CurrencyDropdownController } from './catalog/currency/currency-dropdown.controller';
import { UnitController } from './catalog/unit/unit.controller';
import { UnitRepository } from './catalog/unit/unit.repository';
import { VoucherBookController } from './catalog/voucher-book/voucher-book.controller';
import { VoucherBookRepository } from './catalog/voucher-book/voucher-book.repository';
import { DropdownController } from './catalog/dropdown/dropdown.controller';
import { UnitOfMeasureRepository } from './catalog/dropdown/unit-of-measure.repository';
import { GroupAndExpenseRepository } from './catalog/dropdown/group-and-expense.repository';
import { SimpleDropdownRepository } from './catalog/dropdown/simple-dropdown.repository';
import { ScopedDropdownController } from './catalog/dropdown/scoped-dropdown.controller';
import { ScopedDropdownRepository } from './catalog/dropdown/scoped-dropdown.repository';
import { ProceduralDropdownRepository } from './catalog/dropdown/procedural-dropdown.repository';

@Module({ controllers: [HealthController, AuthController, RatesController, AccountingPeriodController, SystemConfigController, MethodCatalogController, VoucherSetupController, AdministrationController, CurrencyController, ExchangeRateController, CurrencyDropdownController, UnitController, VoucherBookController, DropdownController, ScopedDropdownController], providers: [AuthService, AuthRepository, DatabaseService, UserTokenGuard, RatesRepository, AccountingPeriodRepository, SystemConfigRepository, MethodCatalogRepository, VoucherSetupRepository, AdministrationRepository, CurrencyRepository, ExchangeRateRepository, UnitRepository, VoucherBookRepository, UnitOfMeasureRepository, GroupAndExpenseRepository, SimpleDropdownRepository, ScopedDropdownRepository, ProceduralDropdownRepository] })
export class AppModule {}
