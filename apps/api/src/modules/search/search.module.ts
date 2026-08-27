import { Module } from '@nestjs/common';
import { ContentModule } from '../content/content.module';
import { TopicsModule } from '../topics/topics.module';
import { SearchController } from './search.controller';

@Module({
  imports: [ContentModule, TopicsModule],
  controllers: [SearchController],
})
export class SearchModule {}
