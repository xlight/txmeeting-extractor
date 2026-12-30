/**
 * ChaptersView 组件 - 会议统计视图
 * 使用图表展示三类统计数据：智能话题、参会人员发言时长、会议章节
 */

import React, { useCallback, useMemo } from 'react';
import { resolveChapterInfos } from '../../../utils/chapter-stats';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  AreaChart,
  Area,
} from 'recharts';
import { useMeetingData } from '../../contexts/MeetingDataContext';
import { formatDuration, formatPercentage, formatTime } from '../../utils/format';
import type {
  TopicInfo,
  ParticipantSpeakingTime,
  ChapterInfo,
  Chapter,
} from '../../../types/meeting';
import styles from './ChaptersView.module.css';

// 图表配色方案
const COLORS = [
  '#3b82f6', // 蓝色
  '#8b5cf6', // 紫色
  '#ec4899', // 粉色
  '#f59e0b', // 橙色
  '#10b981', // 绿色
  '#06b6d4', // 青色
  '#f43f5e', // 红色
  '#8b5cf6', // 紫色
  '#6366f1', // 靛蓝
  '#14b8a6', // 蓝绿
];

export function ChaptersView() {
  const { meetingData, isLoading } = useMeetingData();

  // 从会议数据中获取统计信息
  const statistics = meetingData?.statistics || {
    topics: [],
    participants: [],
    chapters: [],
  };

  // 时间轴事件（query-timeline，新版页面稳定可得；无真实章节时作为章节来源，否则作为独立信息区块）
  const timelineChapters = meetingData?.timeline_chapters || [];

  // 会议章节：statistics.chapters 优先；旧缓存为空且 chapters 非空时读时回退派生（与后台统计同一实现）
  const chapterInfos = resolveChapterInfos(statistics.chapters, meetingData?.chapters, {
    meetingDuration: meetingData?.metadata?.duration || 0,
    chapterDetails: meetingData?.chapter_details,
  });

  // 检查数据可用性
  const hasTopics = statistics.topics.length > 0;
  const hasParticipants = statistics.participants.length > 0;
  const hasChapters = chapterInfos.length > 0;
  // 时间轴作为章节来源时已计入「会议章节」，不再渲染独立「时间轴」区块，避免重复
  const chaptersFromTimeline = meetingData?.chapters_source === 'timeline';
  const hasTimeline = timelineChapters.length > 0 && !chaptersFromTimeline;
  const hasAnyData = hasTopics || hasParticipants || hasChapters || hasTimeline;

  // 生成导航项
  const navItems = useMemo(() => {
    const items = [];
    if (hasTopics) items.push({ id: 'topics', label: '智能话题', icon: '🏷️' });
    if (hasParticipants)
      items.push({ id: 'participants', label: '参会人员发言', icon: '👥' });
    if (hasChapters)
      items.push({ id: 'chapters', label: '会议章节', icon: '📑' });
    if (hasTimeline)
      items.push({ id: 'timeline', label: '时间轴', icon: '⏱️' });
    return items;
  }, [hasTopics, hasParticipants, hasChapters, hasTimeline]);

  // 滚动到指定锚点
  const scrollToSection = useCallback((sectionId: string) => {
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  if (isLoading) {
    return (
      <div className={styles.loadingState}>
        <div className={styles.spinner}></div>
        <p>加载中...</p>
      </div>
    );
  }

  if (!meetingData) {
    return (
      <div className={styles.emptyState}>
        <p>暂无会议数据</p>
      </div>
    );
  }

  if (!hasAnyData) {
    return (
      <div className={styles.emptyState}>
        <p>暂无统计数据</p>
        <p className={styles.emptyHint}>
          智能话题 / 发言时长 / 智能章节需要腾讯会议页面生成对应数据，
          新版记录页未提供时无法获取；请在页面生成后重试
        </p>
      </div>
    );
  }

  return (
    <div className={styles.chaptersView}>
      {/* 头部 */}
      <div className={styles.header}>
        <h2 className={styles.title}>📊 会议统计</h2>
      </div>

      {/* 快速导航 */}
      {navItems.length > 1 && (
        <div className={styles.navigation}>
          <div className={styles.navLabel}>快速跳转:</div>
          <div className={styles.navButtons}>
            {navItems.map((item) => (
              <button
                key={item.id}
                className={styles.navButton}
                onClick={() => scrollToSection(item.id)}
                aria-label={`跳转到${item.label}`}
              >
                <span className={styles.navIcon}>{item.icon}</span>
                <span className={styles.navText}>{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 统计内容容器 */}
      <div className={styles.contentContainer}>
        {/* 智能话题统计 */}
        {hasTopics && (
          <div id="topics" className={styles.section}>
            <div className={styles.sectionHeader}>
              <span className={styles.sectionIcon}>🏷️</span>
              <h3 className={styles.sectionTitle}>
                智能话题 ({statistics.topics.length})
              </h3>
            </div>
            <div className={styles.sectionContent}>
              <TopicsChart topics={statistics.topics} />
            </div>
          </div>
        )}

        {/* 参会人员发言统计 */}
        {hasParticipants && (
          <div id="participants" className={styles.section}>
            <div className={styles.sectionHeader}>
              <span className={styles.sectionIcon}>👥</span>
              <h3 className={styles.sectionTitle}>
                参会人员发言 ({statistics.participants.length})
              </h3>
            </div>
            <div className={styles.sectionContent}>
              <ParticipantsChart participants={statistics.participants} />
            </div>
          </div>
        )}

        {/* 会议章节统计 */}
        {hasChapters && (
          <div id="chapters" className={styles.section}>
            <div className={styles.sectionHeader}>
              <span className={styles.sectionIcon}>📑</span>
              <h3 className={styles.sectionTitle}>
                会议章节 ({chapterInfos.length})
                {chaptersFromTimeline ? ' · 来自时间轴' : ''}
              </h3>
            </div>
            <div className={styles.sectionContent}>
              <ChaptersChart chapters={chapterInfos} />
            </div>
          </div>
        )}

        {/* 时间轴（独立信息区块：仅在存在真实章节、时间轴未作为章节来源时展示） */}
        {hasTimeline && (
          <div id="timeline" className={styles.section}>
            <div className={styles.sectionHeader}>
              <span className={styles.sectionIcon}>⏱️</span>
              <h3 className={styles.sectionTitle}>
                时间轴 ({timelineChapters.length})
              </h3>
            </div>
            <div className={styles.sectionContent}>
              <TimelineList events={timelineChapters} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ==================== 时间轴列表（query-timeline 事件） ====================

interface TimelineListProps {
  events: Chapter[];
}

function TimelineList({ events }: TimelineListProps) {
  const sorted = [...events].sort((a, b) => a.start_time - b.start_time);

  return (
    <div className={styles.timelineList}>
      {sorted.map((event, index) => {
        const hasEnd =
          event.end_time !== undefined && event.end_time > 0;
        const duration =
          hasEnd && event.start_time > 0
            ? Math.max(0, event.end_time - event.start_time)
            : undefined;
        return (
          <div key={event.id ? event.id : `timeline-${index}`} className={styles.timelineItem}>
            <div className={styles.timelineMarker}></div>
            <div className={styles.timelineBody}>
              <div className={styles.timelineTime}>
                {formatTime(event.start_time)}
                {hasEnd && duration !== undefined
                  ? ' → ' + formatTime(event.end_time) + '（' + formatDuration(duration) + '）'
                  : ''}
              </div>
              <div className={styles.timelineTitle}>{event.title}</div>
              {event.summary && event.summary !== event.title && (
                <div className={styles.timelineSummary}>{event.summary}</div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ==================== 智能话题图表 ====================

interface TopicsChartProps {
  topics: TopicInfo[];
}

function TopicsChart({ topics }: TopicsChartProps) {
  // 只显示前10个话题，避免图表过于拥挤
  const displayTopics = topics.slice(0, 10);

  // 自定义工具提示
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className={styles.chartTooltip}>
          <p className={styles.tooltipTitle}>{data.name}</p>
          <p className={styles.tooltipValue}>
            时长: {formatDuration(data.duration)}
          </p>
          <p className={styles.tooltipPercentage}>
            占比: {formatPercentage(data.percentage)}
          </p>
        </div>
      );
    }
    return null;
  };

  // 自定义标签
  const renderLabel = (entry: any) => {
    if (entry.percentage > 3) {
      return `${entry.percentage.toFixed(1)}%`;
    }
    return '';
  };

  return (
    <div className={styles.chartContainer}>
      <ResponsiveContainer width="100%" height={400}>
        <PieChart>
          <Pie
            data={displayTopics}
            dataKey="percentage"
            nameKey="name"
            cx="50%"
            cy="50%"
            outerRadius={120}
            label={renderLabel}
            labelLine={false}
          >
            {displayTopics.map((entry, index) => (
              <Cell
                key={`cell-${index}`}
                fill={COLORS[index % COLORS.length]}
              />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip />} />
          <Legend
            layout="vertical"
            align="right"
            verticalAlign="middle"
            formatter={(value: string) => {
              // 截断过长的话题名称
              return value.length > 12 ? value.substring(0, 12) + '...' : value;
            }}
          />
        </PieChart>
      </ResponsiveContainer>
      {topics.length > 10 && (
        <div className={styles.chartNote}>
          * 仅显示前 10 个话题，共 {topics.length} 个
        </div>
      )}
    </div>
  );
}

// ==================== 参会人员图表 ====================

interface ParticipantsChartProps {
  participants: ParticipantSpeakingTime[];
}

function ParticipantsChart({ participants }: ParticipantsChartProps) {
  // 准备图表数据（转换为分钟）
  const chartData = participants.map((p) => ({
    name: p.name,
    time: Math.round(p.totalTime / 60000), // 转换为分钟
    percentage: p.percentage,
    avatarUrl: p.avatarUrl,
  }));

  // 自定义工具提示
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className={styles.chartTooltip}>
          <div className={styles.tooltipHeader}>
            {data.avatarUrl && (
              <img
                src={data.avatarUrl}
                alt={data.name}
                className={styles.tooltipAvatar}
              />
            )}
            <p className={styles.tooltipTitle}>{data.name}</p>
          </div>
          <p className={styles.tooltipValue}>发言时长: {data.time} 分钟</p>
          <p className={styles.tooltipPercentage}>
            占比: {formatPercentage(data.percentage)}
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className={styles.chartContainer}>
      <ResponsiveContainer
        width="100%"
        height={Math.max(400, participants.length * 40)}
      >
        <BarChart
          data={chartData}
          layout="vertical"
          margin={{ top: 5, right: 30, left: 80, bottom: 5 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis type="number" stroke="#6b7280" />
          <YAxis
            type="category"
            dataKey="name"
            width={70}
            stroke="#6b7280"
            tick={{ fontSize: 12 }}
          />
          <Tooltip content={<CustomTooltip />} />
          <Bar dataKey="time" name="发言时长(分钟)" radius={[0, 8, 8, 0]}>
            {chartData.map((entry, index) => (
              <Cell
                key={`cell-${index}`}
                fill={COLORS[index % COLORS.length]}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ==================== 会议章节图表 ====================

interface ChaptersChartProps {
  chapters: ChapterInfo[];
}

function ChaptersChart({ chapters }: ChaptersChartProps) {
  // 准备图表数据（累积时间轴）
  const chartData = chapters.map((chapter, index) => {
    const startMinute = Math.round(chapter.startTime / 60000);
    const endMinute = Math.round(chapter.endTime / 60000);

    return {
      index: index + 1,
      name: `第${index + 1}章`,
      title: chapter.title,
      start: startMinute,
      end: endMinute,
      duration: Math.round(chapter.duration / 60000),
      percentage: chapter.percentage,
    };
  });

  // 自定义工具提示
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className={styles.chartTooltip}>
          <p className={styles.tooltipTitle}>
            {data.name}: {data.title}
          </p>
          <p className={styles.tooltipValue}>时长: {data.duration} 分钟</p>
          <p className={styles.tooltipPercentage}>
            占比: {formatPercentage(data.percentage)}
          </p>
          <p className={styles.tooltipTime}>
            开始: {data.start} 分钟 → 结束: {data.end} 分钟
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className={styles.chartContainer}>
      <ResponsiveContainer width="100%" height={350}>
        <AreaChart
          data={chartData}
          margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
        >
          <defs>
            <linearGradient id="colorDuration" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8} />
              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.1} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis
            dataKey="index"
            label={{ value: '章节', position: 'insideBottom', offset: -5 }}
            stroke="#6b7280"
          />
          <YAxis
            label={{ value: '时长(分钟)', angle: -90, position: 'insideLeft' }}
            stroke="#6b7280"
          />
          <Tooltip content={<CustomTooltip />} />
          <Area
            type="monotone"
            dataKey="duration"
            stroke="#3b82f6"
            strokeWidth={2}
            fillOpacity={1}
            fill="url(#colorDuration)"
          />
        </AreaChart>
      </ResponsiveContainer>

      {/* 章节详细列表 */}
      <div className={styles.chaptersList}>
        {chapters.map((chapter, index) => (
          <div key={chapter.id} className={styles.chapterItem}>
            {/* 章节封面（get-chapter.cover_url，有则显示） */}
            {chapter.coverUrl ? (
              <img
                className={styles.chapterCover}
                src={chapter.coverUrl}
                alt={`第 ${index + 1} 章封面`}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  // 封面加载失败（链接过期/跨域）时隐藏，避免破图
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : null}
            <div className={styles.chapterHeader}>
              <span className={styles.chapterNumber}>第 {index + 1} 章</span>
              <span className={styles.chapterTitle}>{chapter.title}</span>
            </div>
            <div className={styles.chapterMeta}>
              <span className={styles.chapterDuration}>
                ⏱️ {formatDuration(chapter.duration)}
              </span>
              <span className={styles.chapterPercentage}>
                📊 {formatPercentage(chapter.percentage)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
