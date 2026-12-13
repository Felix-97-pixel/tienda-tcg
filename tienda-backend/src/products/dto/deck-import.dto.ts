import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class DeckImportEntryDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  cardCode?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(99)
  quantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  setCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  collectorNum?: string;

  @IsOptional()
  @IsBoolean()
  isFoil?: boolean;
}

export class DeckImportMatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(150)
  @ValidateNested({ each: true })
  @Type(() => DeckImportEntryDto)
  entries: DeckImportEntryDto[];

  @IsOptional()
  @IsBoolean()
  preferExactPrinting?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  gameId?: string;
}
