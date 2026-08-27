import { Type } from 'class-transformer';
import {
  IsEnum, IsIn, IsInt, IsOptional, IsString, IsUrl, IsUUID, Length, MaxLength,
} from 'class-validator';
import { CommentType, FeedSort, PostType } from '../../../common/enums';
import { PaginationQuery } from '../../../common/pagination';

export class CreatePostDto {
  @IsUUID()
  topicId: string;

  @IsEnum(PostType)
  type: PostType;

  @IsString() @Length(3, 300)
  title: string;

  @IsOptional() @IsString() @MaxLength(20000)
  content?: string;

  @IsOptional() @IsUrl({ require_protocol: true }) @MaxLength(2048)
  url?: string;

  @IsOptional() @IsUrl({ require_protocol: true }) @MaxLength(2048)
  imageUrl?: string;
}

export class UpdatePostDto {
  @IsOptional() @IsString() @Length(3, 300) title?: string;
  @IsOptional() @IsString() @MaxLength(20000) content?: string;
}

export class CreateCommentDto {
  @IsOptional() @IsUUID()
  parentCommentId?: string;

  @IsOptional() @IsEnum(CommentType)
  type?: CommentType;

  @IsString() @Length(1, 10000)
  content: string;

  @IsOptional() @IsUrl({ require_protocol: true }) @MaxLength(2048)
  url?: string;

  @IsOptional() @IsUrl({ require_protocol: true }) @MaxLength(2048)
  imageUrl?: string;
}

export class UpdateCommentDto {
  @IsString() @Length(1, 10000)
  content: string;
}

export class ListPostsQuery extends PaginationQuery {
  @IsOptional() @IsEnum(FeedSort)
  sort?: FeedSort = FeedSort.HOT;

  /** Window for `top`, in hours. */
  @IsOptional() @Type(() => Number) @IsInt()
  windowHours?: number;
}

export class VoteDto {
  @Type(() => Number) @IsIn([1, 0, -1])
  value: number;
}
