/**
 * 章节统计派生（单一实现）
 *
 * 把归一化后的 Chapter[] 派生为 UI/导出使用的 ChapterInfo[]：
 *   - 按 start_time 升序排序
 *   - end_time 为正数时直接采用；否则非末章取下一章 start_time，末章取会议时长
 *   - duration 非负；percentage 为占会议时长的百分数（会议时长未知时为 0）
 *   - 封面按 chapter_id 从 chapter_details 回填（get-chapter 的 cover_url）
 *
 * 说明：Chapter.end_time 在三种来源下语义不同——chapter_details 为占位 0，
 * timeline_chapters 为派生值（= 下一事件 start_time，末项 0），minutes.chapters 为上游提供。
 * 上述规则对三者结果一致，因此这里不做来源特判。
 *
 * 后台统计（response-handler）、两个视图的旧缓存回退与 Markdown 导出都 MUST 复用本函数，
 * 不得再各自维护一份推算逻辑。
 */

import type { Chapter, ChapterDetail, ChapterInfo } from '../types/meeting';

export interface BuildChapterInfosOptions {
  /** 会议总时长（毫秒）；0 或缺省表示未知 */
  meetingDuration?: number;
  /** 用于回填封面的章节详情（可选） */
  chapterDetails?: ChapterDetail[];
}

/** 判断 end_time 是否为「有效」：存在、非 NaN 且为正数 */
function hasValidEndTime(value: number | undefined | null): value is number {
  return (
    value !== undefined &&
    value !== null &&
    !isNaN(value) &&
    value > 0
  );
}

export function buildChapterInfos(
  chapters: Chapter[] | undefined | null,
  options: BuildChapterInfosOptions = {}
): ChapterInfo[] {
  if (!chapters || chapters.length === 0) return [];

  const meetingDuration = options.meetingDuration || 0;
  const chapterDetails = options.chapterDetails || [];

  const sorted = [...chapters].sort((a, b) => a.start_time - b.start_time);

  return sorted
    .map((ch, index) => {
      const endTime = hasValidEndTime(ch.end_time)
        ? ch.end_time
        : index < sorted.length - 1
          ? sorted[index + 1].start_time
          : meetingDuration;
      const duration = Math.max(0, endTime - ch.start_time);
      const percentage =
        meetingDuration > 0 ? (duration / meetingDuration) * 100 : 0;

      return {
        id: ch.id,
        title: ch.title,
        startTime: ch.start_time,
        // 章节封面来自 get-chapter 的 cover_url（经 chapter_details 透传）
        coverUrl: chapterDetails.find((d) => d.chapter_id === ch.id)?.cover_url,
        summary: ch.summary,
        duration,
        percentage,
        endTime,
      };
    })
    .filter((ch) => ch.startTime >= 0);
}

/**
 * 旧缓存回退的统一入口：statistics.chapters 为空且 chapters 非空时，
 * 以 chapters 为准读时派生；否则原样返回 statistics.chapters。
 *
 * 回退条件同时要求两者，避免把「真实 0 章」误判为「旧口径未计算」。
 * 不写回 storage——重新提取后由后台统计覆盖。
 */
export function resolveChapterInfos(
  statisticsChapters: ChapterInfo[] | undefined | null,
  chapters: Chapter[] | undefined | null,
  options: BuildChapterInfosOptions = {}
): ChapterInfo[] {
  if (statisticsChapters && statisticsChapters.length > 0) {
    return statisticsChapters;
  }
  return buildChapterInfos(chapters, options);
}
