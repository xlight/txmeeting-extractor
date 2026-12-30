/**
 * 概览「智能话题」预览数据派生
 * 优先使用 statistics.topics（与统计视图同源，percentage 已是 0~100），
 * 为空时回退 smart_topics（0~1 小数，需批量归一化，片段数取 scope.length）。
 */
import { MeetingStatistics, SmartTopic } from '../../types/meeting';
import { normalizePercentages } from '../../utils/extractor';

export interface OverviewTopicPreview {
  id: string;
  name: string;
  percentage: number; // 0~100
  duration?: number; // 毫秒
  segments?: number; // 片段数（仅 smart_topics 来源）
}

export function buildOverviewTopics(
  statistics: MeetingStatistics | undefined | null,
  smartTopics: SmartTopic[] | undefined | null
): OverviewTopicPreview[] {
  const statTopics = statistics && Array.isArray(statistics.topics) ? statistics.topics : [];
  if (statTopics.length > 0) {
    return statTopics.map((topic) => ({
      id: topic.id,
      name: topic.name,
      percentage: Number.isFinite(topic.percentage) ? topic.percentage : 0,
      duration: topic.duration,
    }));
  }
  const rawTopics = Array.isArray(smartTopics) ? smartTopics : [];
  if (rawTopics.length === 0) return [];
  const normalized = normalizePercentages(rawTopics.map((t) => t.percentage));
  return rawTopics.map((topic, index) => {
    const start = Number(topic.start_time);
    const end = Number(topic.end_time);
    return {
      id: topic.topic_id,
      name: topic.topic_name,
      percentage: normalized[index] ?? 0,
      duration: Number.isFinite(start) && Number.isFinite(end) ? end - start : undefined,
      segments: Array.isArray(topic.scope) ? topic.scope.length : 0,
    };
  });
}