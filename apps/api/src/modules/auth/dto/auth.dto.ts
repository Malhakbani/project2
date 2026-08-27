import { Transform } from 'class-transformer';
import {
  IsEmail, IsEnum, IsOptional, IsString, Length, MaxLength,
} from 'class-validator';
import { Language } from '../../../common/enums';

export class RequestOtpDto {
  @IsEmail({}, { message: 'auth.invalid_email' })
  @Transform(({ value }) => String(value ?? '').trim().toLowerCase())
  @MaxLength(320)
  email: string;

  @IsOptional() @IsEnum(Language)
  language?: Language;
}

export class VerifyOtpDto {
  @IsEmail({}, { message: 'auth.invalid_email' })
  @Transform(({ value }) => String(value ?? '').trim().toLowerCase())
  email: string;

  @IsString() @Length(6, 6)
  code: string;

  @IsOptional() @IsString() @MaxLength(128)
  deviceId?: string;

  @IsOptional() @IsEnum(Language)
  language?: Language;
}

export class RefreshDto {
  @IsString() @MaxLength(256)
  refreshToken: string;
}
