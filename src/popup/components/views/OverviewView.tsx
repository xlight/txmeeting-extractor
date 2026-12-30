/**
 * OverviewView 组件 - 概览视图
 */

import React from 'react';
import { useMeetingData } from '../../contexts/MeetingDataContext';
import {
  formatDateTime,
  formatDuration,
  formatNumber,
  formatBytes,
} from '../../utils/format';
import type { RecordingInfo } from '../../../types/meeting';
import { buildOverviewTopics } from '../../utils/overview-topics';
import { resolveChapterInfos } from '../../../utils/chapter-stats';
import styles from './OverviewView.module.css';

export function OverviewView() {
  const { meetingData, isLoading, error } = useMeetingData();

  if (isLoading) {
    return (
      <div className={styles.loadingState}>
        <div className={styles.spinner}></div>
        <p>加载中...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.errorState}>
        <p>❌ {error}</p>
        <p className={styles.errorHint}>请访问腾讯会议录制页面后重试</p>
      </div>
    );
  }

  if (!meetingData) {
    return (
      <div className={styles.emptyState}>
        <p>暂无会议数据</p>
        <p className={styles.emptyHint}>请访问腾讯会议录制页面以加载数据</p>
      </div>
    );
  }

  const {
    metadata,
    summary,
    transcript,
    participants,
    chapters,
    chapter_details,
    statistics,
    todo_list,
    todo_items,
    smart_topics,
    topic_summary_data,
    chapter_summary_data,
    speaker_summary_data,
    creator,
    share_info,
    recording_info,
    deepseek_summary_data,
    chapters_source,
    timeline_chapters,
  } = meetingData;

  // 计算统计数据
  const transcriptWordCount =
    transcript?.reduce((sum, item) => sum + item.text.length, 0) || 0;
  const participantsCount = participants?.length || 0;
  // 章节数量与统计视图同源：statistics.chapters 优先；旧缓存（statistics.chapters 缺失或为空）
  // 且 chapters 非空时按 chapters 读时回退派生，与后台统计共用同一实现，不写回 storage。
  const chaptersCount = resolveChapterInfos(statistics?.chapters, chapters, {
    meetingDuration: metadata?.duration || 0,
    chapterDetails: chapter_details,
  }).length;
  const timelineCount =
    chapters_source === 'timeline' ? timeline_chapters?.length || 0 : 0;
  // 智能话题预览：statistics.topics 优先，否则 smart_topics 归一化（0~100）
  const overviewTopics = buildOverviewTopics(statistics, smart_topics);

  // 检查新纪要数据是否可用
  // 主题纪要：旧链路 topic_summary_data 优先，回退新版 query API 的 deepseek_summary（主题摘要）
  const hasTopicSummary =
    topic_summary_data?.summary_status === 2 ||
    deepseek_summary_data?.summary_status === 2;
  const topicSummarySource =
    topic_summary_data?.summary_status === 2
      ? topic_summary_data
      : deepseek_summary_data;
  const hasChapterSummary = chapter_summary_data?.summary_status === 2;
  const hasSpeakerSummary = speaker_summary_data?.summary_status === 2;

  return (
    <div className={styles.overviewView}>
      {/* 会议基本信息 */}
      <div className={styles.card}>
        <h2 className={styles.cardTitle}>📋 会议信息</h2>
        <div className={styles.infoGrid}>
          <div className={styles.infoItem}>
            <span className={styles.infoLabel}>会议标题:</span>
            <span className={styles.infoValue}>
              {metadata.title || '未知会议'}
            </span>
          </div>
          <div className={styles.infoItem}>
            <span className={styles.infoLabel}>开始时间:</span>
            <span className={styles.infoValue}>
              {metadata.start_time
                ? formatDateTime(new Date(metadata.start_time).toISOString())
                : '-'}
            </span>
          </div>
          <div className={styles.infoItem}>
            <span className={styles.infoLabel}>会议时长:</span>
            <span className={styles.infoValue}>
              {metadata.duration ? formatDuration(metadata.duration) : '-'}
            </span>
          </div>
          {metadata.meeting_code && (
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>会议号:</span>
              <span className={styles.infoValue}>{metadata.meeting_code}</span>
            </div>
          )}
          {creator && (creator.name || creator.app_id) && (
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>创建者:</span>
              <span className={styles.infoValue}>
                {creator.name || creator.app_id}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 录制信息 */}
      {(recording_info ||
        (share_info &&
          (share_info.allow_download !== undefined ||
            share_info.has_password !== undefined))) && (
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>🎬 录制信息</h2>
          <div className={styles.recordInfo}>
            {recording_info?.cover_url && (
              <div className={styles.coverWrap}>
                <img
                  className={styles.cover}
                  src={recording_info.cover_url}
                  alt={recording_info.name || '录制封面'}
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                  }}
                />
              </div>
            )}
            <div className={styles.recordDetails}>
              {recording_info?.name && (
                <div className={styles.recordItem}>
                  <span className={styles.recordLabel}>录制名称:</span>
                  <span className={styles.recordValue}>
                    {recording_info.name}
                  </span>
                </div>
              )}
              {recording_info?.duration &&
                Number(recording_info.duration) > 0 && (
                  <div className={styles.recordItem}>
                    <span className={styles.recordLabel}>录制时长:</span>
                    <span className={styles.recordValue}>
                      {formatDuration(Number(recording_info.duration))}
                    </span>
                  </div>
                )}
              {recording_info?.size &&
                Number(recording_info.size) > 0 && (
                  <div className={styles.recordItem}>
                    <span className={styles.recordLabel}>录制大小:</span>
                    <span className={styles.recordValue}>
                      {formatBytes(recording_info.size)}
                    </span>
                  </div>
                )}
              {(() => {
                const rec = recording_info as
                  | (RecordingInfo & { view_counts?: number; download_counts?: number })
                  | undefined;
                const viewCount =
                  rec?.view_count ?? rec?.view_counts ?? share_info?.total_view_count;
                const downloadCount =
                  rec?.download_count ??
                  rec?.download_counts ??
                  share_info?.total_download_count;
                return (
                  <>
                    {typeof viewCount === 'number' &&
                      !isNaN(viewCount) &&
                      viewCount > 0 && (
                        <div className={styles.recordItem}>
                          <span className={styles.recordLabel}>观看次数:</span>
                          <span className={styles.recordValue}>
                            {formatNumber(viewCount)}
                          </span>
                        </div>
                      )}
                    {typeof downloadCount === 'number' &&
                      !isNaN(downloadCount) &&
                      downloadCount > 0 && (
                        <div className={styles.recordItem}>
                          <span className={styles.recordLabel}>下载次数:</span>
                          <span className={styles.recordValue}>
                            {formatNumber(downloadCount)}
                          </span>
                        </div>
                      )}
                  </>
                );
              })()}
            </div>
          </div>
          {share_info &&
            (share_info.allow_download !== undefined ||
              share_info.has_password !== undefined) && (
              <div className={styles.tagRow}>
                {typeof share_info.allow_download === 'boolean' && (
                  <span
                    className={[
                      styles.tag,
                      share_info.allow_download
                        ? styles.tagOk
                        : styles.tagWarn,
                    ].join(' ')}
                  >
                    {share_info.allow_download ? '允许下载' : '不允许下载'}
                  </span>
                )}
                {typeof share_info.has_password === 'boolean' && (
                  <span
                    className={[
                      styles.tag,
                      share_info.has_password ? styles.tagWarn : styles.tagOk,
                    ].join(' ')}
                  >
                    {share_info.has_password ? '需密码访问' : '无需密码'}
                  </span>
                )}
              </div>
            )}
        </div>
      )}

      {/* AI 纪要 */}
      {summary && (
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>✨ AI 纪要</h2>
          <p className={styles.summaryText}>{summary}</p>
        </div>
      )}

      {/* 统计数据 */}
      <div className={styles.card}>
        <h2 className={styles.cardTitle}>📊 统计数据</h2>
        <div className={styles.statsGrid}>
          <div className={styles.statItem}>
            <div className={styles.statValue}>
              {formatNumber(transcriptWordCount)}
            </div>
            <div className={styles.statLabel}>转写字数</div>
          </div>
          <div className={styles.statItem}>
            <div className={styles.statValue}>{participantsCount}</div>
            <div className={styles.statLabel}>参与人数</div>
          </div>
          <div className={styles.statItem}>
            <div className={styles.statValue}>{chaptersCount}</div>
            <div className={styles.statLabel}>章节数量</div>
          </div>
          <div className={styles.statItem}>
            <div className={styles.statValue}>{transcript?.length || 0}</div>
            <div className={styles.statLabel}>转写段落</div>
          </div>
        </div>
        {timelineCount > 0 && (
          <div className={styles.timelineHint}>
            ℹ️ 当前章节由时间轴事件转换而来（{timelineCount} 段）
          </div>
        )}
      </div>

      {/* AI 纪要状态（仅当存在已生成的纪要时显示，避免新版页面恒为「待生成」） */}
      {(hasTopicSummary || hasChapterSummary || hasSpeakerSummary) && (
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>🤖 AI 纪要状态</h2>
        <div className={styles.summaryStatus}>
          <div className={styles.statusItem}>
            <span className={styles.statusIcon}>
              {hasTopicSummary ? '✅' : '⏳'}
            </span>
            <span className={styles.statusLabel}>主题纪要</span>
            <span className={styles.statusValue}>
              {hasTopicSummary ? '已生成' : '待生成'}
            </span>
          </div>
          {hasTopicSummary && topicSummarySource && (
            <div className={styles.topicSummaryBlock}>
              {topicSummarySource.begin_summary && (
                <p className={styles.topicSummaryText}>
                  {topicSummarySource.begin_summary}
                </p>
              )}
              {(topicSummarySource.sub_points || []).slice(0, 5).map((point, i) => (
                <div key={i} className={styles.subPointItem}>
                  <div className={styles.subPointTitle}>
                    {point.sub_point_title}
                  </div>
                  {(point.sub_point_vec_items || []).length > 0 && (
                    <ul className={styles.subPointList}>
                      {(point.sub_point_vec_items || []).slice(0, 3).map((item, j) => (
                        <li key={j}>{item.point}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className={styles.statusItem}>
            <span className={styles.statusIcon}>
              {hasChapterSummary ? '✅' : '⏳'}
            </span>
            <span className={styles.statusLabel}>分章节纪要</span>
            <span className={styles.statusValue}>
              {hasChapterSummary
                ? `${chapter_summary_data?.summary_list?.length || 0} 章`
                : '待生成'}
            </span>
          </div>
          <div className={styles.statusItem}>
            <span className={styles.statusIcon}>
              {hasSpeakerSummary ? '✅' : '⏳'}
            </span>
            <span className={styles.statusLabel}>发言人观点</span>
            <span className={styles.statusValue}>
              {hasSpeakerSummary
                ? `${speaker_summary_data?.speakers_opinions?.length || 0} 人`
                : '待生成'}
            </span>
          </div>
        </div>
        </div>
        )}

      {/* 智能话题/待办引导提示（页面无数据入口时） */}
      {overviewTopics.length === 0 && (
        <div className={styles.hintBox}>
          ⚠️ 智能话题数据需要页面发起请求才能获取：请先在腾讯会议记录页打开「智能话题」标签，再回到本插件刷新查看。
        </div>
      )}
      {(!todo_items || todo_items.length === 0) &&
        (!todo_list || todo_list.length === 0) && (
          <div className={styles.hintBox}>
            💡 待办事项可能尚未生成，或在腾讯会议页面查看。
          </div>
        )}

      {/* 智能话题预览 */}
      {overviewTopics.length > 0 && (
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>🔖 智能话题</h2>
          <div className={styles.topicsList}>
            {overviewTopics.slice(0, 5).map((topic, index) => (
              <div key={topic.id || index} className={styles.topicItem}>
                <div className={styles.topicHeader}>
                  <span className={styles.topicNumber}>#{index + 1}</span>
                  <span className={styles.topicName}>{topic.name}</span>
                </div>
                <div className={styles.topicMeta}>
                  <span className={styles.topicPercentage}>
                    占比 {topic.percentage.toFixed(1)}%
                  </span>
                  {topic.segments !== undefined && (
                    <span className={styles.topicSegments}>
                      {topic.segments} 个片段
                    </span>
                  )}
                </div>
              </div>
            ))}
            {overviewTopics.length > 5 && (
              <div className={styles.moreTopics}>
                还有 {overviewTopics.length - 5} 个话题...
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
