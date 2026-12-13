import { Controller, Get, Post, Body, Patch, Param, Delete, Query, UseGuards, BadRequestException, Req, ParseBoolPipe } from '@nestjs/common';
import { Request } from 'express';
import * as jwt from 'jsonwebtoken';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { BulkUploadDto } from './dto/bulk-upload.dto';
import { BulkUpdatePricesDto } from './dto/bulk-update-prices.dto';
import { DeckImportMatchDto } from './dto/deck-import.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/constants/permissions.enum';
import { Role } from '@prisma/client';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) { }



  private async getStoreIdFromToken(req: any): Promise<string | undefined> {
    const headerStoreId = (req.headers['x-store-id'] as string) || (req.query?.storeId as string);

    if (req.user?.userId) {
      const isStoreScoped = req.user.sessionType === 'CASHIER' || req.user.sessionType === 'BRANCH_MANAGER';
      const targetStoreId = isStoreScoped ? req.user.activeStoreId : (headerStoreId || req.user.activeStoreId);
      return this.productsService.getStoreIdByUserId(req.user.userId, targetStoreId);
    }

    let token = req.cookies?.admin_access_token || req.cookies?.access_token;
    if (!token && req.headers?.authorization) {
      const parts = req.headers.authorization.split(' ');
      if (parts.length === 2 && parts[0] === 'Bearer') {
        token = parts[1];
      }
    }
    if (!token) return headerStoreId || undefined;

    try {
      const decoded: any = jwt.verify(token, process.env.JWT_SECRET || '');
      if (decoded && (decoded.sub || decoded.userId)) {
        const userId = decoded.sub || decoded.userId;
        const isStoreScoped = decoded.sessionType === 'CASHIER' || decoded.sessionType === 'BRANCH_MANAGER';
        const targetStoreId = isStoreScoped ? decoded.activeStoreId : (headerStoreId || decoded.activeStoreId);
        return this.productsService.getStoreIdByUserId(userId, targetStoreId);
      }
    } catch (e) {
      return headerStoreId || undefined;
    }
    return headerStoreId || undefined;
  }


  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPERADMIN, Role.ADMIN)
  create(@Body() createProductDto: CreateProductDto) {
    return this.productsService.create(createProductDto);
  }

  /**
   * POST /products/deck-import/match
   * SPEC-010: Empareja un mazo exportado (Moxfield/Arena/MTGO) en lote eligiendo la copia más barata en CLP real
   * y clasificando las cartas sin stock como candidatas a Wishlist.
   */
  @Post('deck-import/match')
  matchDeckImport(@Body() dto: DeckImportMatchDto) {
    return this.productsService.matchDeckImport(dto);
  }

  @Post('bulk-upload')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  bulkUpload(@Req() req: any, @Body() bulkUploadDto: BulkUploadDto) {
    const targetStoreId = (req.headers['x-store-id'] as string) || req.user.activeStoreId;
    const legacyTransfer = bulkUploadDto.transferCommission !== undefined ? bulkUploadDto.transferCommission : false;
    const passTapTradeFee =
      bulkUploadDto.passTapTradeFee !== undefined ? bulkUploadDto.passTapTradeFee : legacyTransfer;
    const passMercadoPagoFee =
      bulkUploadDto.passMercadoPagoFee !== undefined ? bulkUploadDto.passMercadoPagoFee : legacyTransfer;

    return this.productsService.bulkUpload(
      bulkUploadDto.categoryId,
      bulkUploadDto.items,
      req.user.userId,
      bulkUploadDto.applyDevaluations !== undefined ? bulkUploadDto.applyDevaluations : true,
      targetStoreId,
      { passTapTradeFee, passMercadoPagoFee },
      bulkUploadDto.defaultStorageLocationId || undefined,
    );
  }

  @Post('bulk-create-global')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPERADMIN)
  bulkCreateGlobal(@Body() body: { items: any[] }) {
    return this.productsService.bulkCreateGlobal(body.items);
  }

  @Post('bulk-update-stock')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  bulkUpdateStock(@Req() req: any, @Body() bulkUpdateStockDto: any) {
    return this.productsService.bulkUpdateStock(bulkUpdateStockDto.items, req.user.userId);
  }

  @Get('meta/categories/admin')
  getAdminCategories(@Query('isTcg', new ParseBoolPipe({ optional: true })) isTcg?: boolean) {
    return this.productsService.getAdminCategories(isTcg);
  }

  @Post('meta/categories')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  createCategory(@Body() createCategoryDto: CreateCategoryDto) {
    return this.productsService.createCategory(createCategoryDto);
  }

  @Get('meta/categories')
  async getCategories(
    @Req() req: any,
    @Query('storeId') storeId?: string,
    @Query('isTcg', new ParseBoolPipe({ optional: true })) isTcg?: boolean
  ) {
    const resolvedStoreId = storeId || (req.headers['x-store-id'] as string) || undefined;
    return this.productsService.getCategories(resolvedStoreId, isTcg);
  }

  @Patch('meta/categories/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  updateCategory(@Param('id') id: string, @Body() updateCategoryDto: UpdateCategoryDto) {
    return this.productsService.updateCategory(id, updateCategoryDto);
  }

  @Delete('meta/categories/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async deleteCategory(@Param('id') id: string) {
    try {
      await this.productsService.deleteCategory(id);
      return { success: true };
    } catch (e: any) {
      throw new BadRequestException(e.message);
    }
  }

  @Post('meta/brands')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  createBrand(@Body() body: { name: string; imageUrl?: string }) {
    return this.productsService.createBrand(body);
  }

  @Get('meta/brands')
  getBrands() {
    return this.productsService.getBrands();
  }

  @Patch('meta/brands/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  updateBrand(@Param('id') id: string, @Body() body: { name?: string; imageUrl?: string }) {
    return this.productsService.updateBrand(id, body);
  }

  @Delete('meta/brands/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async deleteBrand(@Param('id') id: string) {
    try {
      await this.productsService.deleteBrand(id);
      return { success: true };
    } catch (e: any) {
      throw new BadRequestException(e.message);
    }
  }

  @Get('meta/games')
  getGames() {
    return this.productsService.getGames();
  }

  @Get('meta/expansions')
  async getExpansions(@Req() req: Request, @Query('category') category?: string, @Query('storeId') storeId?: string) {
    return this.productsService.getExpansions(category, storeId);
  }

  @Get('meta/attributes')
  async getAttributes(
    @Req() req: Request,
    @Query('category') category?: string,
    @Query('expansion') expansion?: string,
    @Query('storeId') storeId?: string
  ) {
    return this.productsService.getAttributes(category, expansion, storeId);
  }

  @Get()
  async findAll(
    @Req() req: Request,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('category') category?: string,
    @Query('expansion') expansion?: string,
    @Query('attribute') attribute?: string,
    @Query('search') searchName?: string,
    @Query('storeId') storeId?: string,
    @Query('inventoryOnly') inventoryOnly?: string,
    @Query('publishState') publishState?: string,
    @Query('isTcg') isTcg?: string,
    @Query('buylistOnly') buylistOnly?: string,
    @Query('buylistState') buylistState?: string,
    @Query('adminCatalog') adminCatalog?: string,
    @Query('inStockOnly') inStockOnly?: string,
    @Query('game') game?: string,
    @Query('storageLocationId') storageLocationId?: string
  ) {
    // El storeId restringe los resultados al inventario de la tienda cuando aplica.
    let resolvedStoreId = storeId;
    let resolvedBuylistStoreId = undefined;

    if (inventoryOnly === 'true') {
      const tokenStoreId = await this.getStoreIdFromToken(req);
      if (tokenStoreId) {
        resolvedStoreId = tokenStoreId;
      }
    }

    if (buylistOnly === 'true') {
      const tokenStoreId = await this.getStoreIdFromToken(req);
      if (tokenStoreId) {
        resolvedBuylistStoreId = tokenStoreId;
      }
    }

    const isAdminCatalog = adminCatalog === 'true';
    const isPublic = inventoryOnly !== 'true' && buylistOnly !== 'true' && !isAdminCatalog;

    const pageNumber = page ? parseInt(page, 10) : 1;
    const limitNumber = limit ? parseInt(limit, 10) : 50;
    const state = publishState || 'all';
    const bState = buylistState || 'all';

    let isTcgBool: boolean | undefined = undefined;
    if (isTcg === 'true') isTcgBool = true;
    if (isTcg === 'false') isTcgBool = false;

    const inStockOnlyBool = inStockOnly !== undefined
      ? inStockOnly === 'true'
      : (isPublic && !resolvedStoreId ? true : false);

    let adminCatalogStoreId: string | undefined;
    if (isAdminCatalog) {
      const tokenStoreId = await this.getStoreIdFromToken(req);
      adminCatalogStoreId = tokenStoreId || storeId;
      // En modo Catálogo Maestro NUNCA restringimos la búsqueda a que el producto tenga un item en la tienda.
      // Así se muestran todos los productos globales importados aunque la tienda aún no tenga stock.
      resolvedStoreId = undefined;
    }

    return this.productsService.findAll(pageNumber, limitNumber, category, expansion, attribute, searchName, resolvedStoreId, isPublic, state, isTcgBool, resolvedBuylistStoreId, bState, adminCatalogStoreId, inStockOnlyBool, game, storageLocationId);
  }

  @Get('meta/languages')
  getLanguages() {
    return this.productsService.getLanguages();
  }

  @Get('meta/conditions')
  getConditions() {
    return this.productsService.getConditions();
  }

  @Get('meta/finishes')
  getFinishes(@Query('game') game?: string) {
    return this.productsService.getFinishes(game);
  }

  @Get('by-slug/:slug')
  async getProductBySlug(@Param('slug') slug: string) {
    const product = await this.productsService.findBySlug(slug);
    if (!product) throw new BadRequestException('Product not found');
    return product;
  }

  @Get(':id')
  async findOne(@Req() req: Request, @Param('id') id: string, @Query('adminCatalog') adminCatalog?: string) {
    let adminCatalogStoreId: string | undefined;
    if (adminCatalog === 'true') {
      const tokenStoreId = await this.getStoreIdFromToken(req);
      if (tokenStoreId) {
        adminCatalogStoreId = tokenStoreId;
      }
    }
    return this.productsService.findOne(id, adminCatalogStoreId);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  update(@Param('id') id: string, @Body() updateProductDto: UpdateProductDto) {
    return this.productsService.update(id, updateProductDto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async remove(@Param('id') id: string) {
    try {
      await this.productsService.remove(id);
      return { success: true };
    } catch (e: any) {
      throw new BadRequestException(e.message);
    }
  }

  @Patch('inventory/bulk-publish')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  bulkPublishStoreInventory(@Req() req: any) {
    const targetStoreId = (req.headers['x-store-id'] as string) || req.user.activeStoreId;
    return this.productsService.bulkPublishStoreInventory(req.user.userId, targetStoreId);
  }

  /**
   * PATCH /products/inventory/bulk-prices
   * SPEC-009: Actualización atómica en bloque de precios de variantes hermanas recalculadas.
   */
  @Patch('inventory/bulk-prices')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LOCAL_STOCK_MANAGE)
  bulkUpdateInventoryPrices(
    @Body() dto: BulkUpdatePricesDto,
    @Req() req: any,
  ) {
    const targetStoreId = (req.headers['x-store-id'] as string) || req.user?.activeStoreId;
    return this.productsService.bulkUpdateInventoryPrices(
      dto.items,
      req.user?.userId,
      req.user?.role,
      targetStoreId,
    );
  }

  @Patch('inventory/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPERADMIN)
  updateInventoryItem(
    @Param('id') id: string,
    @Body() body: { price?: number; stock?: number; isPublished?: boolean; storageLocationId?: string | null },
    @Req() req: any,
  ) {
    return this.productsService.updateInventoryItem(id, body, req.user?.userId, req.user?.role);
  }

  @Delete('inventory/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPERADMIN)
  async removeInventoryItem(@Param('id') id: string, @Req() req: any) {
    try {
      await this.productsService.removeInventoryItem(id, req.user?.userId, req.user?.role);
      return { success: true };
    } catch (e: any) {
      throw new BadRequestException(e.message);
    }
  }

  @Post(':productId/inventory')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPERADMIN)
  addInventoryItem(@Req() req: any, @Param('productId') productId: string, @Body() body: any) {
    const targetStoreId = (req.headers['x-store-id'] as string) || req.user?.activeStoreId;
    return this.productsService.addInventoryItem(productId, body, req.user?.userId, targetStoreId);
  }

  /**
   * Endpoint público para consultar la serie temporal histórica de precios de un producto.
   * Utilizado en la vista de detalle de carta para renderizar gráficos de cotización.
   */
  @Get(':id/price-history')
  getPriceHistory(
    @Param('id') id: string,
    @Query('days') days?: string,
    @Query('finishId') finishId?: string,
  ) {
    const numDays = days ? parseInt(days, 10) : 30;
    return this.productsService.getPriceHistory(id, numDays, finishId);
  }
}
