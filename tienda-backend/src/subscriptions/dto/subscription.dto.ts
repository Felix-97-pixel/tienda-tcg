import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class RenewSubscriptionDto {
  @IsNumber()
  @Min(1)
  periodMonths: number; // 1, 6 o 12

  @IsString()
  @IsOptional()
  planId?: string; // Si desea cambiar de plan al renovar
}

export class ConfirmRenewalDto {
  @IsString()
  token_ws: string;
}
