import { forwardRef, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../prisma/prisma.module';
import { PaymentsModule } from '../payments/payments.module';
import { UfService } from './uf.service';
import { StoreRegistrationService } from './store-registration.service';
import { StoreRegistrationController } from './store-registration.controller';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionsController } from './subscriptions.controller';

@Module({
  imports: [
    PrismaModule,
    forwardRef(() => PaymentsModule),
    ConfigModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: '1d' },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [StoreRegistrationController, SubscriptionsController],
  providers: [UfService, StoreRegistrationService, SubscriptionsService],
  exports: [UfService, SubscriptionsService],
})
export class SubscriptionsModule {}
