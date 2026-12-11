import { Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
  ArrayMinSize,
  IsObject,
} from 'class-validator';

export class OrderItemDto {
  @IsString()
  @IsNotEmpty()
  productId: string;

  @IsString()
  @IsOptional()
  inventoryItemId?: string;

  @IsString()
  @IsNotEmpty()
  productName: string;

  @IsNumber()
  @Min(1)
  quantity: number;

  @IsNumber()
  @Min(0)
  unitPrice: number;
}

export class CreateOrderDto {
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  city?: string;

  @IsString()
  @IsOptional()
  cityCode?: string;

  @IsString()
  @IsOptional()
  regionCode?: string;

  @IsString()
  @IsOptional()
  notes?: string;

  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  @ArrayMinSize(1)
  items: OrderItemDto[];

  @IsString()
  @IsOptional()
  currency?: string;

  @IsNumber()
  @IsOptional()
  exchangeRate?: number;

  @IsNumber()
  @IsOptional()
  gatewayFee?: number;

  @IsObject()
  @IsNotEmpty()
  storeShippingProviders: Record<string, string>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  couponCodes?: string[];

  // Mercado Pago Fields for Custom Checkout (opcionales para Webpay Plus)
  @IsString()
  @IsOptional()
  token?: string;

  @IsString()
  @IsOptional()
  issuer_id?: string;

  @IsString()
  @IsOptional()
  payment_method_id?: string;

  @IsNumber()
  @IsOptional()
  installments?: number;

  @IsOptional()
  payer?: any;
}
