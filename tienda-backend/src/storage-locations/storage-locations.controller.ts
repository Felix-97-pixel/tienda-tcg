import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/constants/permissions.enum';
import { StorageLocationsService } from './storage-locations.service';
import {
  AssignBulkStorageLocationDto,
  CreateStorageLocationDto,
  UpdateStorageLocationDto,
} from './dto/storage-location.dto';

interface AdminRequest extends Request {
  user: {
    userId: string;
    activeStoreId?: string;
  };
}

@Controller('storage-locations')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class StorageLocationsController {
  constructor(private readonly storageLocationsService: StorageLocationsService) {}

  private async getScopedStoreId(req: AdminRequest): Promise<string> {
    const headerStoreId =
      (req.headers['x-store-id'] as string) ||
      (req.headers['x-branch-id'] as string) ||
      req.user.activeStoreId;
    return this.storageLocationsService.resolveStoreId(req.user.userId, headerStoreId);
  }

  @Get()
  @RequirePermissions(Permission.CATALOG_READ)
  async list(@Req() req: AdminRequest) {
    const storeId = await this.getScopedStoreId(req);
    return this.storageLocationsService.listByStore(storeId);
  }

  @Get(':locationKey/items')
  @RequirePermissions(Permission.CATALOG_READ)
  async listItems(
    @Req() req: AdminRequest,
    @Param('locationKey') locationKey: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const storeId = await this.getScopedStoreId(req);
    return this.storageLocationsService.listItems(storeId, locationKey, {
      search,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 40,
    });
  }

  @Post()
  @RequirePermissions(Permission.LOCAL_STOCK_MANAGE)
  async create(@Req() req: AdminRequest, @Body() dto: CreateStorageLocationDto) {
    const storeId = await this.getScopedStoreId(req);
    return this.storageLocationsService.create(storeId, dto);
  }

  @Post('assign-bulk')
  @RequirePermissions(Permission.LOCAL_STOCK_MANAGE)
  async assignBulk(@Req() req: AdminRequest, @Body() dto: AssignBulkStorageLocationDto) {
    const storeId = await this.getScopedStoreId(req);
    return this.storageLocationsService.assignBulk(storeId, dto);
  }

  @Patch(':id')
  @RequirePermissions(Permission.LOCAL_STOCK_MANAGE)
  async update(
    @Req() req: AdminRequest,
    @Param('id') id: string,
    @Body() dto: UpdateStorageLocationDto,
  ) {
    const storeId = await this.getScopedStoreId(req);
    return this.storageLocationsService.update(storeId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions(Permission.LOCAL_STOCK_MANAGE)
  async remove(@Req() req: AdminRequest, @Param('id') id: string) {
    const storeId = await this.getScopedStoreId(req);
    return this.storageLocationsService.remove(storeId, id);
  }
}
