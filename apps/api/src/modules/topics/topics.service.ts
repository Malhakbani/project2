import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, IsNull, Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { AuthenticatedUser } from '../../common/decorators';
import {
  AdminPermission, ModeratorPermission, TopicStatus,
} from '../../common/enums';
import { page } from '../../common/pagination';
import { Topic, TopicFollow } from '../../database/entities';
import { SearchService } from '../../providers/search.service';
import { CreateTopicDto, ListTopicsQuery, UpdateTopicDto } from './dto/topics.dto';
import { ModeratorsService } from './moderators.service';

export interface TopicView {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  parentTopicId: string | null;
  status: TopicStatus;
  followerCount: number;
  postCount: number;
  interests: string[] | null;
  isFollowing?: boolean;
  subtopics?: TopicView[];
}

@Injectable()
export class TopicsService {
  constructor(
    @InjectRepository(Topic) private readonly topics: Repository<Topic>,
    @InjectRepository(TopicFollow) private readonly follows: Repository<TopicFollow>,
    private readonly moderators: ModeratorsService,
    private readonly search: SearchService,
  ) {}

  async getById(id: string): Promise<Topic> {
    const topic = await this.topics.findOne({ where: { id } });
    if (!topic) throw ApiError.notFound('topic.not_found');
    return topic;
  }

  async getBySlug(slug: string): Promise<Topic> {
    const topic = await this.topics.findOne({ where: { slug: slug.toLowerCase() } });
    if (!topic) throw ApiError.notFound('topic.not_found');
    return topic;
  }

  async view(topic: Topic, viewerId?: string, withSubtopics = false): Promise<TopicView> {
    const base: TopicView = {
      id: topic.id,
      slug: topic.slug,
      nameAr: topic.nameAr,
      nameEn: topic.nameEn,
      descriptionAr: topic.descriptionAr,
      descriptionEn: topic.descriptionEn,
      parentTopicId: topic.parentTopicId,
      status: topic.status,
      followerCount: topic.followerCount,
      postCount: topic.postCount,
      interests: topic.interests,
    };
    if (viewerId) {
      base.isFollowing = await this.follows.exists({ where: { userId: viewerId, topicId: topic.id } });
    }
    if (withSubtopics) {
      const children = await this.topics.find({
        where: { parentTopicId: topic.id, status: TopicStatus.ACTIVE },
        order: { followerCount: 'DESC' },
      });
      base.subtopics = await Promise.all(children.map((c) => this.view(c, viewerId)));
    }
    return base;
  }

  async list(query: ListTopicsQuery, viewerId?: string) {
    const qb = this.topics.createQueryBuilder('t').where('t.status = :status', {
      status: TopicStatus.ACTIVE,
    });
    if (query.rootOnly) qb.andWhere('t.parentTopicId IS NULL');
    else if (query.parentTopicId) qb.andWhere('t.parentTopicId = :parent', { parent: query.parentTopicId });

    if (query.q) {
      const needle = query.q;
      // Matches Arabic and English names alike; Meilisearch handles ranked search.
      qb.andWhere(
        new Brackets((w) => {
          w.where('t.nameAr LIKE :q', { q: `%${needle}%` })
            .orWhere('LOWER(t.nameEn) LIKE :lq', { lq: `%${needle.toLowerCase()}%` })
            .orWhere('t.slug LIKE :lq', { lq: `%${needle.toLowerCase()}%` });
        }),
      );
    }

    const [rows, total] = await qb
      .orderBy('t.followerCount', 'DESC')
      .addOrderBy('t.postCount', 'DESC')
      .take(query.limit)
      .skip(query.offset)
      .getManyAndCount();

    const items = await Promise.all(rows.map((t) => this.view(t, viewerId)));
    return page(items, query.limit!, query.offset!, total);
  }

  /** Topic tree for the explorer: main topics with their subtopics. */
  async tree(viewerId?: string): Promise<TopicView[]> {
    const roots = await this.topics.find({
      where: { parentTopicId: IsNull(), status: TopicStatus.ACTIVE },
      order: { followerCount: 'DESC' },
    });
    return Promise.all(roots.map((r) => this.view(r, viewerId, true)));
  }

  async create(actor: AuthenticatedUser, dto: CreateTopicDto): Promise<Topic> {
    const slug = dto.slug.toLowerCase();
    if (!/^[a-z0-9-]{2,64}$/.test(slug)) throw new ApiError('topic.slug_taken');
    if (await this.topics.exists({ where: { slug } })) throw ApiError.conflict('topic.slug_taken');

    if (dto.parentTopicId) {
      const parent = await this.getById(dto.parentTopicId);
      // Only one level of nesting: subtopics can't have subtopics of their own.
      if (parent.parentTopicId) throw new ApiError('topic.nesting_too_deep');
      await this.moderators.assertCanModerate(
        actor, parent.id, ModeratorPermission.MANAGE_SUBTOPICS,
      );
    } else if (!actor.permissions?.includes(AdminPermission.TOPIC_MANAGE)) {
      // Main topics are curated by the platform, not user-created.
      throw ApiError.forbidden('admin.forbidden');
    }

    const topic = await this.topics.save(
      this.topics.create({
        slug,
        nameAr: dto.nameAr,
        nameEn: dto.nameEn,
        descriptionAr: dto.descriptionAr ?? null,
        descriptionEn: dto.descriptionEn ?? null,
        parentTopicId: dto.parentTopicId ?? null,
        interests: dto.interests ?? null,
        createdById: actor.id,
      }),
    );
    await this.search.upsert([
      { id: topic.id, kind: 'topic', title: `${topic.nameAr} ${topic.nameEn}`, topicSlug: topic.slug },
    ]);
    return topic;
  }

  async update(actor: AuthenticatedUser, topicId: string, dto: UpdateTopicDto): Promise<Topic> {
    const topic = await this.getById(topicId);
    await this.moderators.assertCanModerate(actor, topic.id, ModeratorPermission.MANAGE_SUBTOPICS);
    Object.assign(topic, {
      nameAr: dto.nameAr ?? topic.nameAr,
      nameEn: dto.nameEn ?? topic.nameEn,
      descriptionAr: dto.descriptionAr ?? topic.descriptionAr,
      descriptionEn: dto.descriptionEn ?? topic.descriptionEn,
      status: dto.status ?? topic.status,
      interests: dto.interests ?? topic.interests,
    });
    return this.topics.save(topic);
  }

  async follow(userId: string, topicId: string) {
    const topic = await this.getById(topicId);
    const existing = await this.follows.findOne({ where: { userId, topicId } });
    if (!existing) {
      await this.follows.save(this.follows.create({ userId, topicId }));
      await this.topics.increment({ id: topic.id }, 'followerCount', 1);
    }
    return { following: true };
  }

  async unfollow(userId: string, topicId: string) {
    const result = await this.follows.delete({ userId, topicId });
    if (result.affected) await this.topics.decrement({ id: topicId }, 'followerCount', 1);
    return { following: false };
  }

  async followedTopicIds(userId: string): Promise<string[]> {
    const rows = await this.follows.find({ where: { userId } });
    return rows.map((r) => r.topicId);
  }

  async followedTopics(userId: string): Promise<TopicView[]> {
    const ids = await this.followedTopicIds(userId);
    if (!ids.length) return [];
    const topics = await this.topics.find({ where: { id: In(ids) } });
    return Promise.all(topics.map((t) => this.view(t, userId)));
  }

  /**
   * Suggested topics: overlap on interest tags with what the user already
   * follows, then popularity. New accounts fall back to the biggest topics.
   */
  async suggestions(userId: string | undefined, limit: number): Promise<TopicView[]> {
    const followedIds = userId ? await this.followedTopicIds(userId) : [];
    const followed = followedIds.length
      ? await this.topics.find({ where: { id: In(followedIds) } })
      : [];
    const interests = [...new Set(followed.flatMap((t) => t.interests ?? []))];

    const qb = this.topics
      .createQueryBuilder('t')
      .where('t.status = :status', { status: TopicStatus.ACTIVE });
    if (followedIds.length) qb.andWhere('t.id NOT IN (:...followedIds)', { followedIds });

    const candidates = await qb
      .orderBy('t.followerCount', 'DESC')
      .take(limit * 4)
      .getMany();

    const scored = candidates
      .map((t) => ({
        topic: t,
        overlap: (t.interests ?? []).filter((i) => interests.includes(i)).length,
      }))
      .sort((a, b) => b.overlap - a.overlap || b.topic.followerCount - a.topic.followerCount)
      .slice(0, limit);

    return Promise.all(scored.map((s) => this.view(s.topic, userId)));
  }

  async incrementPostCount(topicId: string, delta: number) {
    if (delta > 0) await this.topics.increment({ id: topicId }, 'postCount', delta);
    else if (delta < 0) await this.topics.decrement({ id: topicId }, 'postCount', -delta);
  }
}
