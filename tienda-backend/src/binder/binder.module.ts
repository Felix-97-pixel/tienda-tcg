import { Module } from '@nestjs/common';
import { BinderService } from './binder.service';
import { BinderController } from './binder.controller';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [BinderController],
  providers: [BinderService],
  exports: [BinderService],
})
export class BinderModule {}
