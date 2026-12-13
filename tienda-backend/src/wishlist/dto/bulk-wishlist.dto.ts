import { ArrayMaxSize, ArrayMinSize, IsArray, IsString } from 'class-validator';

export class BulkWishlistDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(150)
  @IsString({ each: true })
  productIds: string[];
}
