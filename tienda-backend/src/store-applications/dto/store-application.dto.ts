import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { StoreApplicationStatus } from '@prisma/client';

export class CreateStoreApplicationDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  applicantName: string;

  @IsEmail()
  @MaxLength(160)
  applicantEmail: string;

  @IsString()
  @MinLength(6)
  @MaxLength(40)
  applicantPhone: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  storeName: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  desiredSubdomain?: string;

  @IsOptional()
  @IsIn(['PHYSICAL_STORE', 'ONLINE_STORE', 'SPECIALIZED_DEALER'])
  businessType?: string;

  @IsOptional()
  @IsBoolean()
  hasSiiActivity?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  rut?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  socialUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  gamesOfInterest?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(80)
  estimatedInventory?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1500)
  message?: string;
}

export class UpdateStoreApplicationDto {
  @IsOptional()
  @IsEnum(StoreApplicationStatus)
  status?: StoreApplicationStatus;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  adminNotes?: string;
}
