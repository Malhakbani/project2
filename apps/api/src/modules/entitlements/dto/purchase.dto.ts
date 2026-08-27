import { IsOptional, IsString, MaxLength } from 'class-validator';

export class RegisterPurchaseDto {
  @IsString() @MaxLength(120)
  productId: string;

  /** Apple's original_transaction_id from the verified StoreKit transaction. */
  @IsString() @MaxLength(120)
  transactionId: string;

  @IsOptional() @IsString() @MaxLength(4096)
  signedTransaction?: string;
}
