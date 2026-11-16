import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateBinderItemDto {
  @IsInt()
  @Min(1)
  @Max(50)
  @IsOptional()
  @Type(() => Number)
  quantity?: number;

  @IsString()
  @IsOptional()
  condition?: string;

  @IsString()
  @IsOptional()
  language?: string;

  @IsBoolean()
  @IsOptional()
  isFoil?: boolean;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  priceTarget?: number;

  @IsBoolean()
  @IsOptional()
  acceptsCredit?: boolean;

  @IsBoolean()
  @IsOptional()
  acceptsCash?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;
}
