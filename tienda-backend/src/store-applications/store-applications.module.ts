import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { StoreApplicationsController } from './store-applications.controller';
import { StoreApplicationsService } from './store-applications.service';

@Module({
  imports: [PrismaModule],
  controllers: [StoreApplicationsController],
  providers: [StoreApplicationsService],
  exports: [StoreApplicationsService],
})
export class StoreApplicationsModule {}
