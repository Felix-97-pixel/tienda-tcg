import { Controller, Get, Post, Body, Param, UseGuards, Request } from '@nestjs/common';
import { StoreCreditService } from './store-credit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { StoresService } from '../stores/stores.service';
import { AdjustCreditDto } from './dto/adjust-credit.dto';

interface AuthenticatedRequest extends Request {
  user: { userId: string; activeStoreId?: string };
  headers: any;
}

@Controller('store-credit')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.SUPERADMIN)
export class StoreCreditController {
  constructor(
    private readonly storeCreditService: StoreCreditService,
    private readonly storesService: StoresService,
  ) {}

  /**
   * Helper to avoid repeating `getStoreByOwner` in every handler.
   */
  private async getStoreId(req: AuthenticatedRequest): Promise<string> {
    const targetStoreId = (req.headers?.['x-store-id'] as string) || req.user?.activeStoreId;
    const store = await this.storesService.getStoreByOwner(req.user.userId, targetStoreId);
    return store.id;
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  async getStoreCredits(@Request() req: AuthenticatedRequest) {
    const storeId = await this.getStoreId(req);
    return this.storeCreditService.getStoreCredits(storeId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('user/:userId')
  async getUserStoreCredit(
    @Request() req: AuthenticatedRequest,
    @Param('userId') userId: string,
  ) {
    const storeId = await this.getStoreId(req);
    return this.storeCreditService.getUserStoreCredit(storeId, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('user/:userId/transactions')
  async getTransactions(
    @Request() req: AuthenticatedRequest,
    @Param('userId') userId: string,
  ) {
    const storeId = await this.getStoreId(req);
    return this.storeCreditService.getTransactions(storeId, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('adjust')
  async adjustCredit(
    @Request() req: AuthenticatedRequest,
    @Body() dto: AdjustCreditDto,
  ) {
    const storeId = await this.getStoreId(req);
    return this.storeCreditService.adjustCredit(storeId, dto);
  }
}
