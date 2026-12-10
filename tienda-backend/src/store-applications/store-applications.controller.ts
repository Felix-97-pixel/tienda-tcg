import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/constants/permissions.enum';
import { StoreApplicationsService } from './store-applications.service';
import {
  CreateStoreApplicationDto,
  UpdateStoreApplicationDto,
} from './dto/store-application.dto';

@Controller('store-applications')
export class StoreApplicationsController {
  constructor(
    private readonly storeApplicationsService: StoreApplicationsService,
  ) {}

  /**
   * POST /api/v1/store-applications
   * Endpoint público para que tiendas interesadas envíen su solicitud de creación de cuenta.
   */
  @Post()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  create(@Body() dto: CreateStoreApplicationDto) {
    return this.storeApplicationsService.createApplication(dto);
  }

  /**
   * GET /api/v1/store-applications
   * Bandeja de gestión exclusiva de Superadministrador (estados: NEW, IN_PROGRESS, CLOSED).
   */
  @Get()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.STORE_APPLICATIONS_MANAGE)
  list(
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.storeApplicationsService.listApplications({ status, search });
  }

  /**
   * PATCH /api/v1/store-applications/:id
   * Cambia estado (NEW -> IN_PROGRESS -> CLOSED) y guarda notas internas de seguimiento.
   */
  @Patch(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.STORE_APPLICATIONS_MANAGE)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateStoreApplicationDto,
    @Req() req: any,
  ) {
    return this.storeApplicationsService.updateApplication(
      id,
      dto,
      req.user.userId,
    );
  }
}
