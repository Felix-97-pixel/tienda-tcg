import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { PaymentsController } from './payments.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { MercadoPagoProvider } from './providers/mercadopago.provider';
import { WebpayProvider } from './providers/webpay.provider';
import { CommandHandlers } from './commands';
import { QueryHandlers } from './queries';
import { MpOAuthController } from './mp-oauth.controller';
import { ReservationCronService } from './cron/reservation.cron';
import { MpTokenService } from './services/mp-token.service';
import { MpWebhookService } from './services/mp-webhook.service';

import { ShippingModule } from '../shipping/shipping.module';
import { TaxModule } from '../tax/tax.module';
import { MailModule } from '../mail/mail.module';

@Module({
  imports: [PrismaModule, CqrsModule, ShippingModule, TaxModule, MailModule],
  controllers: [PaymentsController, MpOAuthController],
  providers: [
    MercadoPagoProvider,
    WebpayProvider,
    ReservationCronService,
    MpTokenService,
    MpWebhookService,
    ...CommandHandlers,
    ...QueryHandlers,
  ],
  exports: [WebpayProvider, MpTokenService],
})
export class PaymentsModule {}
