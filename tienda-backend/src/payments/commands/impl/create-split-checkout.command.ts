import { CreateOrderDto } from '../../dto/create-order.dto';

export class CreateSplitCheckoutCommand {
  constructor(
    public readonly dto: CreateOrderDto,
    public readonly userId: string | null,
    public readonly frontendUrl: string,
    public readonly backendUrl: string,
  ) {}
}
