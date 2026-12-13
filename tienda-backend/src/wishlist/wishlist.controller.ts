import { Controller, Get, Post, Delete, Param, Body, UseGuards, Req } from '@nestjs/common';
import { WishlistService } from './wishlist.service';
import { BulkWishlistDto } from './dto/bulk-wishlist.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';

@Controller('wishlist')
@UseGuards(JwtAuthGuard)
export class WishlistController {
  constructor(private readonly wishlistService: WishlistService) { }

  @Get()
  getWishlist(@Req() req: any) {
    return this.wishlistService.getWishlist(req.user.userId);
  }

  @Get('count')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPERADMIN)
  getWishlistCount(@Req() req: any) {
    const targetStoreId = (req.headers?.['x-store-id'] as string) || req.user?.activeStoreId;
    return this.wishlistService.getWishlistCount(req.user.userId, targetStoreId);
  }

  @Get('products/:productId/leads')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPERADMIN)
  getProductWishlistLeads(
    @Req() req: any,
    @Param('productId') productId: string,
  ) {
    const targetStoreId = (req.headers?.['x-store-id'] as string) || req.user?.activeStoreId;
    return this.wishlistService.getProductWishlistLeads(req.user.userId, productId, targetStoreId);
  }

  /**
   * POST /wishlist/bulk
   * SPEC-010: Agrega múltiples cartas faltantes a la Wishlist en 1 sola consulta idempotente.
   */
  @Post('bulk')
  addProductsBulk(@Req() req: any, @Body() dto: BulkWishlistDto) {
    return this.wishlistService.addProductsBulk(req.user.userId, dto.productIds);
  }

  @Post(':productId')
  addProduct(@Req() req: any, @Param('productId') productId: string) {
    return this.wishlistService.addProduct(req.user.userId, productId);
  }

  @Delete(':productId')
  removeProduct(@Req() req: any, @Param('productId') productId: string) {
    return this.wishlistService.removeProduct(req.user.userId, productId);
  }
}
