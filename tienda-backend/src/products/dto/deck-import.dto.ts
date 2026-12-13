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
  MinLength,
  ValidateNested,
} from 'class-validator';

export class DeckImportEntryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name: string;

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
}
