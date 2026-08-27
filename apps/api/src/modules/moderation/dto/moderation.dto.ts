import { Type } from 'class-transformer';
import {
  IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min,
} from 'class-validator';
import {
  AppealStatus, ModerationActionType, ReportReason, ReportStatus, TargetType,
} from '../../../common/enums';
import { PaginationQuery } from '../../../common/pagination';

export class CreateReportDto {
  @IsEnum(TargetType)
  targetType: TargetType;

  @IsUUID()
  targetId: string;

  @IsEnum(ReportReason)
  reason: ReportReason;

  @IsOptional() @IsString() @MaxLength(1000)
  details?: string;
}

export class ModerationActionDto {
  @IsEnum(ModerationActionType)
  action: ModerationActionType;

  @IsEnum(TargetType)
  targetType: TargetType;

  @IsUUID()
  targetId: string;

  @IsOptional() @IsString() @MaxLength(1000)
  reason?: string;

  /** Required for temporary suspensions; ignored otherwise. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(365)
  durationDays?: number;

  @IsOptional() @IsUUID()
  reportId?: string;
}

export class ResolveReportDto {
  @IsEnum(ReportStatus)
  status: ReportStatus;

  @IsOptional() @IsString() @MaxLength(500)
  note?: string;
}

export class QueueQuery extends PaginationQuery {
  @IsOptional() @IsUUID()
  topicId?: string;

  @IsOptional() @IsEnum(ReportStatus)
  status?: ReportStatus;

  @IsOptional() @IsEnum(ReportReason)
  reason?: ReportReason;
}

export class CreateAppealDto {
  @IsUUID()
  actionId: string;

  @IsString() @MaxLength(2000)
  message: string;
}

export class DecideAppealDto {
  @IsEnum(AppealStatus)
  status: AppealStatus;

  @IsOptional() @IsString() @MaxLength(1000)
  note?: string;

  /** Hand the appeal up to a platform admin instead of deciding it. */
  @IsOptional() @IsBoolean()
  escalate?: boolean;
}
