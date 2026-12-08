import { IsEmail, IsNotEmpty, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';

export class InitStoreRegistrationDto {
  @IsString()
  @IsNotEmpty()
  planId: string;

  @IsNumber()
  @Min(1)
  periodMonths: number;

  @IsEmail()
  @IsNotEmpty()
  ownerEmail: string;

  @IsString()
  @IsNotEmpty()
  ownerName: string;

  @IsString()
  @MinLength(6)
  password: string;

  @IsString()
  @IsNotEmpty()
  companyName: string;

  @IsString()
  @IsNotEmpty()
  rut: string;

  @IsString()
  @IsNotEmpty()
  subdomain: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  communeId?: string;

  @IsString()
  @IsOptional()
  regionId?: string;
}

export class ConfirmRegistrationDto {
  @IsString()
  @IsNotEmpty()
  token_ws: string;
}

/**
 * DTO para registro gratuito de tienda ($0/mes + comisión por venta vía Mercado Pago Split).
 */
export class RegisterFreeStoreDto {
  @IsEmail()
  @IsNotEmpty()
  ownerEmail: string;

  @IsString()
  @IsNotEmpty()
  ownerName: string;

  @IsString()
  @MinLength(6)
  password: string;

  @IsString()
  @IsNotEmpty()
  companyName: string;

  @IsString()
  @IsNotEmpty()
  rut: string;

  @IsString()
  @IsNotEmpty()
  subdomain: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  communeId?: string;

  @IsString()
  @IsOptional()
  regionId?: string;
}
