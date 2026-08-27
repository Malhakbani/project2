import { Type } from 'class-transformer';
import {
  IsBoolean, IsEnum, IsOptional, IsString, Length, MaxLength, ValidateNested,
} from 'class-validator';
import { Language } from '../../../common/enums';

export class ChangeUsernameDto {
  @IsString() @Length(3, 20)
  username: string;
}

class NotificationPrefsDto {
  @IsOptional() @IsBoolean() push?: boolean;
  @IsOptional() @IsBoolean() replies?: boolean;
  @IsOptional() @IsBoolean() mentions?: boolean;
  @IsOptional() @IsBoolean() trending?: boolean;
  @IsOptional() @IsBoolean() modActions?: boolean;
}

export class UpdateSettingsDto {
  @IsOptional() @IsEnum(Language)
  languagePref?: Language;

  @IsOptional() @IsString() @MaxLength(300)
  bio?: string;

  @IsOptional() @ValidateNested() @Type(() => NotificationPrefsDto)
  notifications?: NotificationPrefsDto;
}
