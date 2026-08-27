import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsEnum, IsOptional, IsString, IsUUID, Length, MaxLength,
} from 'class-validator';
import { ModeratorPermission, TopicStatus } from '../../../common/enums';
import { PaginationQuery } from '../../../common/pagination';

export class CreateTopicDto {
  @IsString() @Length(2, 64)
  slug: string;

  @IsString() @Length(2, 80)
  nameAr: string;

  @IsString() @Length(2, 80)
  nameEn: string;

  @IsOptional() @IsString() @MaxLength(500)
  descriptionAr?: string;

  @IsOptional() @IsString() @MaxLength(500)
  descriptionEn?: string;

  @IsOptional() @IsUUID()
  parentTopicId?: string;

  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true })
  interests?: string[];
}

export class UpdateTopicDto {
  @IsOptional() @IsString() @Length(2, 80) nameAr?: string;
  @IsOptional() @IsString() @Length(2, 80) nameEn?: string;
  @IsOptional() @IsString() @MaxLength(500) descriptionAr?: string;
  @IsOptional() @IsString() @MaxLength(500) descriptionEn?: string;
  @IsOptional() @IsEnum(TopicStatus) status?: TopicStatus;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) interests?: string[];
}

export class AssignModeratorDto {
  @IsUUID()
  userId: string;

  @IsArray() @IsEnum(ModeratorPermission, { each: true })
  permissions: ModeratorPermission[];
}

export class ListTopicsQuery extends PaginationQuery {
  @IsOptional() @IsUUID()
  parentTopicId?: string;

  @IsOptional() @IsString()
  q?: string;

  @IsOptional() @Type(() => Boolean)
  rootOnly?: boolean;
}
