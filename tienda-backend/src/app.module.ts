import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { ProductsModule } from './products/products.module';
//Precios Automaticos
import { PriceUpdaterModule } from './price-updater/price-updater.module';
import { ScheduleModule } from '@nestjs/schedule'; // <-- IMPORTANTE
import { SyncModule } from './sync/sync.module';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { UploadModule } from './upload/upload.module';
import { WishlistModule } from './wishlist/wishlist.module';
import { PaymentsModule } from './payments/payments.module';
import { SettingsModule } from './settings/settings.module';
import { CurrenciesModule } from './currencies/currencies.module';
import { ShippingModule } from './shipping/shipping.module';
import { MailModule } from './mail/mail.module';

import { StoresModule } from './stores/stores.module';
import { ExpansionsModule } from './expansions/expansions.module';
import { GamesModule } from './games/games.module';
import { PlansModule } from './plans/plans.module';
import { BuylistModule } from './buylist/buylist.module';
import { StoreCreditModule } from './store-credit/store-credit.module';
import { CouponsModule } from './coupons/coupons.module';
import { WithdrawalsModule } from './withdrawals/withdrawals.module';
import { LocationsModule } from './locations/locations.module';
import { PosModule } from './pos/pos.module';
import { TaxModule } from './tax/tax.module';
import { BinderModule } from './binder/binder.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { StorageLocationsModule } from './storage-locations/storage-locations.module';
import { StoreApplicationsModule } from './store-applications/store-applications.module';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';

@Module({
  imports: [
    // 1. PRIMERO cargamos la configuración (isGlobal: true lo hace disponible para el resto)
    ConfigModule.forRoot({ 
      isGlobal: true,
      envFilePath: '.env' 
    }),
    
    // Rate Limiting global (100 reqs por minuto por IP)
    ThrottlerModule.forRoot([{
      ttl: 60000,
      limit: 100,
    }]),

    // 2. AHORA ya pueden cargar los módulos que dependen de variables de entorno
    PrismaModule, 
    ProductsModule, 
    ScheduleModule.forRoot(),
    PriceUpdaterModule,
    SyncModule,
    UsersModule,
    AuthModule,
    UploadModule,
    WishlistModule,
    PaymentsModule,
    SettingsModule,
    CurrenciesModule,
    ShippingModule,
    MailModule,
    StoresModule,
    ExpansionsModule,
    GamesModule,
    PlansModule,
    BuylistModule,
    StoreCreditModule,
    CouponsModule,
    WithdrawalsModule,
    LocationsModule,
    PosModule,
    TaxModule,
    BinderModule,
    SubscriptionsModule,
    StorageLocationsModule,
    StoreApplicationsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}