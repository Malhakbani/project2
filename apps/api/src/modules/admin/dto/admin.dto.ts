import { Type } from 'class-transformer';
import {
  IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min,
} from 'class-validator';
import {
  AdminRole, BadgeKind, EntitlementType, TargetType, UserStatus,
} from '../../../common/enums';
import { PaginationQuery } from '../../../common/pagination';

export class AdminUserQuery extends PaginationQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsEnum(UserStatus) status?: UserStatus;
}

export class AdminUserStatusDto {
  @IsEnum(UserStatus)
  status: UserStatus;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(365)
  durationDays?: number;

  @IsOptional() @IsString() @MaxLength(500)
  reason?: string;
}

export class AdminContentQuery extends PaginationQuery {
  @IsOptional() @IsUUID() topicId?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() @MaxLength(200) q?: string;
}

export class AdminContentActionDto {
  @IsEnum(TargetType) targetType: TargetType;
  @IsUUID() targetId: string;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class GrantRoleDto {
  @IsUUID() userId: string;
  @IsEnum(AdminRole) role: AdminRole;
}

export class CreateBadgeDto {
  @IsString() @Length(2, 64) key: string;
  @IsString() @Length(2, 80) nameAr: string;
  @IsString() @Length(2, 80) nameEn: string;
  @IsEnum(BadgeKind) kind: BadgeKind;
  @IsOptional() @IsString() @MaxLength(300) descriptionAr?: string;
  @IsOptional() @IsString() @MaxLength(300) descriptionEn?: string;
  @IsOptional() @IsString() @MaxLength(120) iconRef?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class GrantBadgeDto {
  @IsUUID() badgeId: string;
}

export class GrantEntitlementDto {
  @IsEnum(EntitlementType) type: EntitlementType;
  @IsOptional() @IsString() @MaxLength(200) note?: string;
}
