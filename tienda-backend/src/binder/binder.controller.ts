import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { BinderService } from './binder.service';
import { AddBinderItemDto } from './dto/add-binder-item.dto';
import { UpdateBinderItemDto } from './dto/update-binder-item.dto';
import { CommunityBinderQueryDto } from './dto/community-binder-query.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/constants/permissions.enum';

@Controller('binder')
@UseGuards(JwtAuthGuard)
export class BinderController {
  constructor(private readonly binderService: BinderService) {}

  /**
   * Obtiene la carpeta de venta del usuario autenticado
   */
  @Get('me')
  getMyBinder(@Req() req: any) {
    return this.binderService.getUserBinder(req.user.userId);
  }

  /**
   * Agrega una carta a la carpeta del usuario
   */
  @Post()
  addItem(@Req() req: any, @Body() dto: AddBinderItemDto) {
    return this.binderService.addItem(req.user.userId, dto);
  }

  /**
   * Actualiza cantidad o datos de una carta en la carpeta
   */
  @Patch(':id')
  updateItem(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateBinderItemDto,
  ) {
    return this.binderService.updateItem(req.user.userId, id, dto);
  }

  /**
   * Quita una carta de la carpeta
   */
  @Delete(':id')
  removeItem(@Req() req: any, @Param('id') id: string) {
    return this.binderService.removeItem(req.user.userId, id);
  }

  /**
   * Radar de Sourcing para tiendas: Búsqueda y exploración de cartas de la comunidad
   */
  @Get('community')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.SOURCING_READ, Permission.CATALOG_READ)
  getCommunityBinder(
    @Req() req: any,
    @Query() query: CommunityBinderQueryDto,
  ) {
    return this.binderService.getCommunityBinder(req.user.userId, query);
  }
}
