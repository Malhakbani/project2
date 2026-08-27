import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class PaginationQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit?: number = 20;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  offset?: number = 0;

  @IsOptional() @IsString()
  cursor?: string;
}

export interface Page<T> {
  items: T[];
  total?: number;
  nextOffset: number | null;
}

export function page<T>(items: T[], limit: number, offset: number, total?: number): Page<T> {
  return {
    items,
    total,
    nextOffset: items.length === limit ? offset + limit : null,
  };
}
