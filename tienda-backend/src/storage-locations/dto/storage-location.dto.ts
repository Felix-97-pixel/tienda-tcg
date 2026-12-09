import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { StorageLocationType } from '@prisma/client';

export class CreateStorageLocationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  code?: string;

  @IsOptional()
  @IsEnum(StorageLocationType)
  type?: StorageLocationType;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  color?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateStorageLocationDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  code?: string | null;

  @IsOptional()
  @IsEnum(StorageLocationType)
  type?: StorageLocationType;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  color?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  description?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class AssignBulkStorageLocationDto {
  @IsArray()
  @IsString({ each: true })
  inventoryItemIds: string[];

  @IsOptional()
  @IsString()
  storageLocationId?: string | null;
}
