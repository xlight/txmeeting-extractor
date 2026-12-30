/**
 * 数据提取和转换工具
 * 从腾讯会议 API 响应中提取结构化数据
 * 基于真实 API 响应结构重构
 */

import { buildChapterInfos } from './chapter-stats';
import {
  MeetingData,
  MeetingMetadata,
  TranscriptSegment,
  Participant,
  ActionItem,
  Chapter,
  MinutesDetailResponse,
  CommonRecordInfoResponse,
  TranscriptParagraph,
  isMinutesDetailResponse,
  isCommonRecordInfoResponse,
  parseNumber,
  parseTimestamp,
  decodeBase64,
  isValidArray,
  RecordingInfo,
  // 新增类型
  FullSummary,
  ChapterDetail,
  TimelineEvent,
  TodoItem,
  SmartTopic,
  RecordingFile,
  // UI 展示类型
  TopicInfo,
  ParticipantSpeakingTime,
  ChapterInfo,
  // 新增响应类型
  GetFullSummaryResponse,
  GetChapterResponse,
  GetTimeLineResponse,
  GetMulSummaryAndTodoResponse,
  GetSmartTopicResponse,
  GetMultiRecordFileResponse,
  // 新增类型守卫
  isGetFullSummaryResponse,
  isGetChapterResponse,
  isGetTimeLineResponse,
  isGetMulSummaryAndTodoResponse,
  isGetSmartTopicResponse,
  isGetMultiRecordFileResponse,
  // 新版页面 API 类型
  QuerySummaryAndNoteResponse,
  QueryTimelineResponse,
  OfficialTemplateSummaryData,
  isQuerySummaryAndNoteResponse,
  isQueryTimelineResponse,
  SummaryDataBase,
  TodoItemData,
  MeetingCreator,
  ShareInfo,
  TodoData,
  SummaryWrapperData,
  TemplateSummaryData,
  YuanbaoSummaryData,
  SummaryPreferences,
  GraphicTemplateSummaryData,
  GraphicComponent,
  SummaryReplacement,
  SummaryMultimedia,
} from '../types/meeting';
import { formatDuration } from './format';

// ==================== 2026-12 适配工具函数 ====================

/**
 * 单值百分比兜底归一化
 * 仅在无法做批量判定时使用。规则：0 < v < 1 视为小数并 ×100（排除 1，避免把 100% 误判为 1%）；
 * 其余原样返回；无效值返回 0。
 * 注意：单值启发式无法区分 (0,1) 区间内的 1% 与 100% 两种量纲，优先使用 normalizePercentages 批量判定。
 * @param value - 原始百分比值
 * @returns 0~100 的百分数
 */
export function normalizePercentage(value: unknown): number {
  const num = parseNumber(value);
  if (num === undefined || isNaN(num) || !isFinite(num) || num < 0) {
    return 0;
  }
  return num > 0 && num < 1 ? num * 100 : num;
}

/**
 * 批量归一化百分比量级（首选）
 * 利用"同一响应内所有占比之和 ≈ 100%（百分数口径）或 ≈ 1（小数口径）"的聚合约束判定整批量纲，
 * 避免单值启发式对 1 / 0.01 等边界值的误判（设计评审 Round 2 采纳社区建议）。
 * 判定顺序：sum ∈ (0, 1.5] → 整批 ×100（真实样本话题占比之和为 1.09，腾讯各话题存在时间重叠，和不一定恰好为 1）；
 * 否则（sum ≈ 100 或更大）→ 原样。
 * @param values - 同一响应内的原始占比数组
 * @returns 与输入等长的 0~100 百分数数组
 */
export function normalizePercentages(values: unknown[]): number[] {
  const nums = values.map((v) => parseNumber(v)).filter((n): n is number => n !== undefined && n > 0);
  const sum = nums.reduce((acc, n) => acc + n, 0);
  const isRatio = nums.length > 0 && sum > 0 && sum <= 1.5;
  return values.map((v) => {
    const num = parseNumber(v);
    if (num === undefined || isNaN(num) || !isFinite(num) || num < 0) return 0;
    if (isRatio) return num * 100;
    // 非小数口径下，仍对明显的小数值做兜底（如混入口径的 0.05），排除 1
    return num > 0 && num < 1 ? num * 100 : num;
  });
}

/**
 * 剥离 Markdown 强调标记（加粗/斜体/删除线/行内代码）
 * 待办名称等纯文本字段中可能含 **加粗**，UI 直接渲染会显示星号
 * @param text - 含 Markdown 标记的文本
 * @returns 去除标记后的纯文本（保留内部内容）
 */
export function stripMarkdownEmphasis(text: string): string {
  if (!text) return '';
  return text
    .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/(^|[^\w])\*([^*\n]+)\*(?!\w)/g, '$1$2')
    .replace(/(^|[^\w])_([^_\n]+)_(?!\w)/g, '$1$2')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

/**
 * 将旧结构（begin_summary/sub_points/end_summary）转为 Markdown 文本
 * 用于模板纪要在旧版页面仍返回结构化字段时的回退
 * @param source - 旧结构纪要数据
 * @returns Markdown 文本；无内容时返回空字符串
 */
export function legacySummaryToMarkdown(
  source: Partial<SummaryDataBase> | null | undefined
): string {
  if (!source) return '';
  const parts: string[] = [];
  if (source.begin_summary && source.begin_summary.trim()) {
    parts.push(source.begin_summary.trim());
  }
  const points = source.sub_points || [];
  if (points.length > 0) {
    const lines: string[] = [];
    points.forEach((point, index) => {
      lines.push(`${index + 1}. ${point.sub_point_title || '无标题'}`);
      for (const item of point.sub_point_vec_items || []) {
        if (item.point) lines.push(`   - ${item.point}`);
      }
    });
    parts.push(lines.join('\n'));
  }
  if (source.end_summary && source.end_summary.trim()) {
    parts.push(source.end_summary.trim());
  }
  return parts.join('\n\n');
}

/**
 * 从 Markdown 载荷或旧结构中提取纪要正文
 * 优先 Markdown（summary 字段），缺失时回退旧结构转换
 * @param source - 可能含 summary（Markdown）或 begin_summary/sub_points 的对象
 * @returns Markdown 正文（空字符串表示无内容）
 */
export function pickSummaryMarkdown(
  source:
    | Partial<TemplateSummaryData>
    | Partial<SummaryDataBase>
    | SummaryWrapperData
    | null
    | undefined
): string {
  if (!source) return '';
  const direct = (source as Partial<TemplateSummaryData>).summary;
  if (typeof direct === 'string' && direct.trim()) {
    return direct.trim();
  }
  const wrapper = source as SummaryWrapperData;
  const inner = wrapper.topic_summary;
  if (inner) {
    const innerMd = (inner as Partial<TemplateSummaryData>).summary;
    if (typeof innerMd === 'string' && innerMd.trim()) {
      return innerMd.trim();
    }
    const legacy = legacySummaryToMarkdown(inner);
    if (legacy) return legacy;
  }
  return legacySummaryToMarkdown(source as Partial<SummaryDataBase>);
}

/**
 * 解析图文总结的 JSON 字符串载荷
 * 官方 content 为 JSON：{ theme, description, speaker, components[] }
 * 解析失败时返回 raw_text 兜底，不抛错
 * @param content - summary_infos[0].content
 * @returns 解析后的字段与组件列表
 */
/**
 * 解析图文总结的 JSON 字符串载荷
 * 官方 content 为 JSON：{ theme, description, speaker, components[] }
 * 支持 highlight / columns / single_column / todos / timeline / outline / steps / metric_cards / table 九种块。
 * 解析失败时返回 raw_text 兜底，不抛错。
 * @param content - summary_infos[].content
 * @returns 解析后的字段与组件列表
 */
export function parseGraphicContent(content: string): {
  theme: string;
  description: string;
  speaker: string;
  components: GraphicComponent[];
  rawText?: string;
} {
  const empty = { theme: '', description: '', speaker: '', components: [] };
  if (!content || typeof content !== 'string') return empty;
  // 剥离 Markdown fence 包裹（LLM 产出偶发 ```json ... ```）
  const source = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const parsed = JSON.parse(source);
    if (!parsed || typeof parsed !== 'object') {
      console.debug('[Extractor] 图文总结 content 非 JSON 对象，回退原始文本');
      return { ...empty, rawText: content };
    }
    const strArray = (value: unknown): string[] | undefined =>
      Array.isArray(value)
        ? value.filter((item): item is string => typeof item === 'string')
        : undefined;
    const componentsRaw = Array.isArray(parsed.components) ? parsed.components : [];
    const components: GraphicComponent[] = componentsRaw
      .filter((c: unknown): c is Record<string, unknown> => !!c && typeof c === 'object')
      .map((c: Record<string, unknown>, idx: number): GraphicComponent => {
        const type = typeof c.type === 'string' ? c.type : 'single_column';
        const position_id =
          typeof c.position_id === 'number'
            ? c.position_id
            : parseNumber(c.position_id) ?? idx + 1;
        const base: GraphicComponent = {
          type,
          position_id,
          title: typeof c.title === 'string' ? c.title : '',
          color: typeof c.color === 'string' ? c.color : undefined,
        };
        if (type === 'columns') {
          const columnsRaw = Array.isArray(c.columns) ? c.columns : [];
          const columns = columnsRaw
            .filter((col: unknown): col is Record<string, unknown> => !!col && typeof col === 'object')
            .map((col) => ({
              sub_title: typeof col.sub_title === 'string' ? col.sub_title : '',
              items: strArray(col.items) || [],
              icon: typeof col.icon === 'string' ? col.icon : undefined,
              color: typeof col.color === 'string' ? col.color : undefined,
            }));
          return {
            ...base,
            columns,
            columns_count:
              typeof c.columns_count === 'number' ? c.columns_count : columns.length,
          };
        }
        if (type === 'table') {
          const tableColumns = (strArray(c.columns) || []).filter((s) => s.trim() !== '');
          const rows = (Array.isArray(c.rows) ? c.rows : [])
            .filter((row: unknown): row is Record<string, unknown> => !!row && typeof row === 'object')
            .map((row) => {
              const out: Record<string, string> = {};
              for (const [key, value] of Object.entries(row)) {
                out[key] =
                  typeof value === 'string'
                    ? value
                    : typeof value === 'number'
                      ? String(value)
                      : '';
              }
              return out;
            })
            .filter((row) => Object.values(row).some((v) => v.trim() !== ''));
          return { ...base, tableColumns, rows };
        }
        if (type === 'todos') {
          const items = (Array.isArray(c.items) ? c.items : [])
            .filter((it: unknown): it is Record<string, unknown> => !!it && typeof it === 'object')
            .map((it) => ({
              task: typeof it.task === 'string' ? it.task : '',
              owners: strArray(it.owners) || [],
              done: typeof it.done === 'boolean' ? it.done : undefined,
              deadline: typeof it.deadline === 'string' ? it.deadline : undefined,
            }))
            .filter((it) => it.task);
          return { ...base, items };
        }
        if (type === 'metric_cards') {
          const cards = (Array.isArray(c.cards) ? c.cards : [])
            .filter((card: unknown): card is Record<string, unknown> => !!card && typeof card === 'object')
            .map((card) => {
              let value: string | number | undefined;
              if (typeof card.value === 'number' && Number.isFinite(card.value)) {
                value = card.value;
              } else if (typeof card.value === 'string' && card.value.trim() !== '') {
                const num = Number(card.value);
                value = Number.isFinite(num) ? num : card.value;
              }
              return {
                value,
                unit: typeof card.unit === 'string' ? card.unit : undefined,
                description:
                  typeof card.description === 'string' ? card.description : undefined,
                tone: typeof card.tone === 'string' ? card.tone : undefined,
              };
            })
            .filter(
              (card) =>
                card.value !== undefined || !!card.unit || !!card.description
            );
          return { ...base, cards };
        }
        if (type === 'timeline' || type === 'outline' || type === 'steps') {
          const nodes = (Array.isArray(c.nodes) ? c.nodes : [])
            .filter((n: unknown): n is Record<string, unknown> => !!n && typeof n === 'object')
            .map((n) => ({
              time:
                typeof n.time === 'string'
                  ? n.time
                  : typeof n.time === 'number'
                    ? String(n.time)
                    : undefined,
              sub_title: typeof n.sub_title === 'string' ? n.sub_title : '',
              description: typeof n.description === 'string' ? n.description : '',
            }))
            .filter((n) => n.sub_title !== '' || n.description !== '');
          return { ...base, nodes };
        }
        if (type === 'highlight') {
          return {
            ...base,
            content: strArray(c.content) || [],
            paragraph: typeof c.paragraph === 'string' ? c.paragraph : undefined,
            bullets: strArray(c.bullets) || [],
          };
        }
        if (type === 'single_column') {
          return { ...base, content: strArray(c.content) || [] };
        }
        // 未知类型：只保留基础定位与标题，不解析未知字段
        return base;
      })
      .sort((a: GraphicComponent, b: GraphicComponent) => a.position_id - b.position_id);
    return {
      theme: typeof parsed.theme === 'string' ? parsed.theme : '',
      description: typeof parsed.description === 'string' ? parsed.description : '',
      speaker: typeof parsed.speaker === 'string' ? parsed.speaker : '',
      components,
    };
  } catch (error) {
    console.debug('[Extractor] 图文总结 content JSON 解析失败，回退原始文本:', (error as Error).message);
    return { ...empty, rawText: content };
  }
}
/**
 * 从 minutes/detail API 响应中提取数据
 */
export function extractFromMinutesDetail(
  response: MinutesDetailResponse
): Partial<MeetingData> {
  if (!isMinutesDetailResponse(response) || !response.minutes) {
    console.warn('[Extractor] 无效的 minutes/detail API 响应');
    return {};
  }

  const { minutes } = response;

  console.log('[DEBUG] extractFromMinutesDetail - 原始 keywords:', {
    rawKeywords: minutes.keywords,
    type: typeof minutes.keywords,
    isArray: Array.isArray(minutes.keywords),
    length: minutes.keywords?.length,
  });

  return {
    // 转写内容：将 3 层嵌套结构（paragraphs → sentences → words）转换为扁平化的段落列表
    transcript: convertParagraphsToSegments(minutes.paragraphs || []),

    // 关键词
    // API 返回的是字符串数组：["关键词1", "关键词2"]
    keywords: minutes.keywords,

    // 章节
    chapters: minutes.chapters
      ?.map(convertChapter)
      .filter(Boolean) as Chapter[],

    // AI 智能总结
    summary: minutes.summary,

    // 行动项
    action_items: minutes.action_items
      ?.map(convertActionItem)
      .filter(Boolean) as ActionItem[],
  };
}

/**
 * 从 common-record-info API 响应中提取数据
 */
export function extractFromCommonRecordInfo(
  response: CommonRecordInfoResponse
): Partial<MeetingData> {
  if (!isCommonRecordInfoResponse(response) || !response.data) {
    console.warn('[Extractor] 无效的 common-record-info API 响应');
    return {};
  }

  const { data } = response;
  const meetingInfo = data.meeting_info;
  const recording = data.recordings?.[0]; // 取第一个录制记录

  // 构建元数据
  const metadata: MeetingMetadata | undefined = meetingInfo
    ? {
        meeting_id: meetingInfo.meeting_id || '',
        recording_id: recording?.id || '',
        title: decodeBase64(meetingInfo.subject || ''), // 解码 Base64
        start_time: parseTimestamp(meetingInfo.start_time),
        end_time: parseTimestamp(meetingInfo.end_time),
        duration: parseNumber(recording?.duration), // 毫秒
        share_id: data.share_id,
        meeting_code: meetingInfo.meeting_code,
        pk_meeting_info_id: data.pk_meeting_info_id,
      }
    : undefined;

  // 创建者信息（record_creator）
  let creator: MeetingCreator | undefined;
  if (data.record_creator) {
    const rc = data.record_creator;
    const name = rc.creator_name || rc.creator_nick_name || rc.creator_name_v2 || '';
    creator = {
      uid: rc.creator_uid,
      name: name || undefined,
      app_id: rc.creator_appId,
    };
    // 全部字段为空时不生成创建者信息
    if (!name && !rc.creator_uid && !rc.creator_appId) {
      creator = undefined;
    }
  }

  // 分享与下载权限（share_info）
  const shareInfo: ShareInfo | undefined = {
    allow_download: data.allow_download,
    sharing_state: data.sharing_state,
    has_password: !!(data.pwd || data.sharing_pwd),
    total_view_count: parseNumber(data.total_view_counts),
    total_download_count: parseNumber(data.total_download_counts),
  };

  return {
    metadata,
    participants: data.meeting_members
      ?.map(convertMeetingMember)
      .filter(Boolean) as Participant[],
    recording_info: recording,
    creator,
    share_info: shareInfo,
  };
}

/**
 * 主提取函数：合并多个 API 响应的数据
 */
export function extractMeetingData(apiResponses: {
  minutesDetail?: MinutesDetailResponse;
  commonRecordInfo?: CommonRecordInfoResponse;
  fullSummary?: GetFullSummaryResponse;
  chapter?: GetChapterResponse;
  timeLine?: GetTimeLineResponse;
  mulSummaryAndTodo?: {
    topicSummary?: GetMulSummaryAndTodoResponse;
    chapterSummary?: GetMulSummaryAndTodoResponse;
    speakerSummary?: GetMulSummaryAndTodoResponse;
  };
  smartTopic?: GetSmartTopicResponse;
  multiRecordFile?: GetMultiRecordFileResponse;
  querySummaryAndNote?: QuerySummaryAndNoteResponse;
  queryTimeline?: QueryTimelineResponse;
}): MeetingData | null {
  try {
    console.log('[Extractor] 开始提取会议数据...');
    console.log('[Extractor] 输入:', {
      hasMinutesDetail: !!apiResponses.minutesDetail,
      hasCommonRecordInfo: !!apiResponses.commonRecordInfo,
      hasFullSummary: !!apiResponses.fullSummary,
      hasChapter: !!apiResponses.chapter,
      hasTimeLine: !!apiResponses.timeLine,
      hasTopicSummary: !!apiResponses.mulSummaryAndTodo?.topicSummary,
      hasChapterSummary: !!apiResponses.mulSummaryAndTodo?.chapterSummary,
      hasSpeakerSummary: !!apiResponses.mulSummaryAndTodo?.speakerSummary,
      hasSmartTopic: !!apiResponses.smartTopic,
      hasRecordingFiles: !!apiResponses.multiRecordFile,
      hasQuerySummaryAndNote: !!apiResponses.querySummaryAndNote,
      hasQueryTimeline: !!apiResponses.queryTimeline,
    });

    // 提取核心数据
    const minutesData = apiResponses.minutesDetail
      ? extractFromMinutesDetail(apiResponses.minutesDetail)
      : {};

    console.log('[Extractor] minutesData 提取结果:', {
      hasMetadata: !!minutesData.metadata,
      hasSummary: !!minutesData.summary,
      transcriptCount: minutesData.transcript?.length || 0,
      keywordsCount: minutesData.keywords?.length || 0,
      keywords: minutesData.keywords,
      fullMinutesData: minutesData,
    });

    const recordData = apiResponses.commonRecordInfo
      ? extractFromCommonRecordInfo(apiResponses.commonRecordInfo)
      : {};

    console.log('[Extractor] recordData 提取结果:', {
      hasMetadata: !!recordData.metadata,
      participantsCount: recordData.participants?.length || 0,
    });

    // 提取增强数据
    const fullSummaryData = apiResponses.fullSummary
      ? extractFromFullSummary(apiResponses.fullSummary)
      : {};

    const chapterData = apiResponses.chapter
      ? extractFromChapter(apiResponses.chapter)
      : {};

    // 旧版时间轴 API（参会者发言统计）
    const timelineData = apiResponses.timeLine
      ? extractFromTimeLine(apiResponses.timeLine)
      : {};

    // 新版时间轴 API（叙事性事件 -> 章节）
    const queryTimelineData = apiResponses.queryTimeline
      ? extractFromQueryTimeline(apiResponses.queryTimeline)
      : {};
    console.log('[Extractor] 🔍 queryTimelineData 提取结果:', {
      hasTimelineChapters: !!queryTimelineData.timeline_chapters,
      count: queryTimelineData.timeline_chapters?.length,
    });

    // 旧版纪要 API
    const todoData = apiResponses.mulSummaryAndTodo
      ? extractFromMulSummaryAndTodo(apiResponses.mulSummaryAndTodo)
      : {};

    // 新版纪要 API（LLM 生成的 Markdown）
    const summaryNoteData = apiResponses.querySummaryAndNote
      ? extractFromQuerySummaryAndNote(apiResponses.querySummaryAndNote)
      : {};

    const topicData = apiResponses.smartTopic
      ? extractFromSmartTopic(apiResponses.smartTopic)
      : {};

    const fileData = apiResponses.multiRecordFile
      ? extractFromMultiRecordFile(apiResponses.multiRecordFile)
      : {};

    console.log('[Extractor] 增强数据提取结果:', {
      hasFullSummary: !!fullSummaryData.full_summary,
      chapterCount: chapterData.chapter_details?.length || 0,
      timelineCount: timelineData.timeline?.length || 0,
      todoListCount: todoData.todo_list?.length || 0,
      todoItemsCount: todoData.todo_items?.length || 0,
      hasTopicSummary: !!todoData.topic_summary_data,
      hasChapterSummary: !!todoData.chapter_summary_data,
      hasSpeakerSummary: !!todoData.speaker_summary_data,
      topicCount: topicData.smart_topics?.length || 0,
      fileCount: fileData.recording_files?.length || 0,
      hasOfficialTemplateSummary:
        !!summaryNoteData.official_template_summary_data,
      timelineChaptersCount: queryTimelineData.timeline_chapters?.length || 0,
    });

    // 章节数据源优先级：chapter_details > chapters > timeline_chapters
    console.log('[Extractor] 🔍 章节优先级检查:', {
      hasChapterDetails: !!chapterData.chapter_details,
      chapterDetailsLength: chapterData.chapter_details?.length,
      hasMinutesChapters: !!minutesData.chapters,
      minutesChaptersLength: minutesData.chapters?.length,
      hasTimelineChapters: !!queryTimelineData.timeline_chapters,
      timelineChaptersLength: queryTimelineData.timeline_chapters?.length,
    });
    // 记录章节来源：timeline 表示无真实章节时使用时间轴事件兜底
    let chaptersSource: 'chapter_details' | 'minutes' | 'timeline' | undefined;
    if (chapterData.chapter_details && chapterData.chapter_details.length > 0) {
      chaptersSource = 'chapter_details';
    } else if (minutesData.chapters && minutesData.chapters.length > 0) {
      chaptersSource = 'minutes';
    } else if (
      queryTimelineData.timeline_chapters &&
      queryTimelineData.timeline_chapters.length > 0
    ) {
      chaptersSource = 'timeline';
    }

    const chapters =
      chaptersSource === 'chapter_details'
        ? chapterData.chapter_details!.map((detail) => ({
            id: detail.chapter_id,
            title: detail.title,
            start_time: detail.start_time,
            // get-chapter 不返回 end_time，此处占位 0；展示时长由 statistics.chapters 按相邻章节推算
            end_time: detail.end_time ?? 0,
            summary: detail.summary,
          }))
        : chaptersSource === 'minutes'
          ? minutesData.chapters
          : chaptersSource === 'timeline'
            ? queryTimelineData.timeline_chapters
            : undefined;

    console.log('[Extractor] 🔍 最终章节数据:', {
      chaptersLength: chapters?.length,
      chaptersSource,
      chaptersType: Array.isArray(chapters) ? 'array' : typeof chapters,
    });

    console.log('[Extractor] 🔍 准备合并数据，keywords 详情:', {
      minutesDataKeywords: minutesData.keywords,
      minutesDataKeywordsType: typeof minutesData.keywords,
      minutesDataKeywordsIsArray: Array.isArray(minutesData.keywords),
      minutesDataKeywordsLength: minutesData.keywords?.length,
    });

    // 待办合并：结构化（旧链路 + 新版 data.todo）优先；结构化全空时合并图文 todos 与正文 markdown 兜底
    const structuredTodoItems = [
      ...(todoData.todo_items || []),
      ...(summaryNoteData.todo_items || []),
    ];
    const graphicTodoItems = summaryNoteData.todo_items_from_graphic || [];
    const markdownTodoItems = summaryNoteData.todo_items_from_markdown || [];
    let mergedTodoItems: TodoItemData[] | undefined;
    if (structuredTodoItems.length > 0) {
      mergedTodoItems = structuredTodoItems;
    } else if (graphicTodoItems.length > 0 || markdownTodoItems.length > 0) {
      mergedTodoItems = mergeTodoFallbacks(graphicTodoItems, markdownTodoItems);
    }

    const mergedData: MeetingData = {
      // 核心数据
      metadata:
        recordData.metadata || minutesData.metadata || createEmptyMetadata(),
      summary: minutesData.summary,
      transcript: minutesData.transcript || [],
      participants: recordData.participants,
      action_items: minutesData.action_items,
      keywords: minutesData.keywords,
      chapters, // 使用转换后的章节数据（timeline 为时间轴兜底章节）
      chapters_source: chaptersSource,
      recording_info: recordData.recording_info,

      // 增强数据
      full_summary: fullSummaryData.full_summary,
      chapter_details: chapterData.chapter_details,
      timeline: timelineData.timeline,
      todo_list: todoData.todo_list,
      smart_topics: topicData.smart_topics,
      recording_files: fileData.recording_files,

      // 新增：三种纪要类型和待办事项
      topic_summary_data: todoData.topic_summary_data,
      chapter_summary_data: todoData.chapter_summary_data,
      speaker_summary_data: todoData.speaker_summary_data,
      // 待办：结构化优先，正文 markdown 兜底
      todo_items: mergedTodoItems,

      // AI 模型纪要（旧链路优先，回退新版 query API）
      deepseek_summary_data:
        todoData.deepseek_summary_data || summaryNoteData.deepseek_summary_data,
      // 纪要偏好（仅元信息 { hunyuan }）
      summary_preferences: todoData.summary_preferences,
      template_summary_data:
        todoData.template_summary_data || summaryNoteData.template_summary_data,
      yuanbao_summary_data:
        todoData.yuanbao_summary_data || summaryNoteData.yuanbao_summary_data,

      // 录制元数据展示
      creator: recordData.creator,
      share_info: recordData.share_info,

      // 新版页面 API 数据
      official_template_summary_data:
        summaryNoteData.official_template_summary_data,
      graphic_template_summary_data:
        summaryNoteData.graphic_template_summary_data,
      timeline_chapters: queryTimelineData.timeline_chapters,
      summary_version: summaryNoteData.summary_version,

      captured_at: Date.now(),
    };

    console.log('[Extractor] 合并后的 metadata:', mergedData.metadata);
    console.log('[Extractor] 🔍 最终 mergedData.keywords:', {
      keywords: mergedData.keywords,
      type: typeof mergedData.keywords,
      isArray: Array.isArray(mergedData.keywords),
      length: mergedData.keywords?.length,
    });

    // 验证必要字段（如果两个都没有，说明数据可能有问题）
    // 但我们允许在 background script 中稍后补充这些 ID
    const hasAnyId =
      mergedData.metadata.meeting_id || mergedData.metadata.recording_id;
    const hasAnyData =
      mergedData.transcript.length > 0 ||
      !!mergedData.summary ||
      (mergedData.keywords && mergedData.keywords.length > 0) ||
      // 仅有章节数据（如单独测试/缓存回放 get-chapter 响应）也视为有效数据
      (mergedData.chapter_details !== undefined &&
        mergedData.chapter_details.length > 0);

    if (!hasAnyId && !hasAnyData) {
      console.warn('[Extractor] 无法提取有效的会议标识或内容');
      console.warn('[Extractor] metadata 详情:', mergedData.metadata);
      return null;
    }

    console.log('[Extractor] ✅ 数据提取成功');
    console.log(
      '[Extractor] 🔍 最终数据包含 DeepSeek 纪要?',
      !!mergedData.deepseek_summary_data
    );
    if (mergedData.deepseek_summary_data) {
      console.log('[Extractor] 🔍 DeepSeek 纪要状态:', {
        status: mergedData.deepseek_summary_data.summary_status,
        pointsCount: mergedData.deepseek_summary_data.sub_points?.length || 0,
      });
    }
    return mergedData;
  } catch (error) {
    console.error('[Extractor] 提取会议数据失败:', error);
    return null;
  }
}

/**
 * 将段落结构转换为扁平化的转写片段
 * 段落 → 句子 → 词语 => 转写片段（以段落为单位）
 */
function convertParagraphsToSegments(
  paragraphs: TranscriptParagraph[]
): TranscriptSegment[] {
  if (!isValidArray(paragraphs)) {
    return [];
  }

  const segments: TranscriptSegment[] = [];

  for (const para of paragraphs) {
    try {
      // 将所有句子的所有词语拼接成段落文本
      const text =
        para.sentences
          ?.flatMap(
            (sentence) => sentence.words?.map((word) => word.text) || []
          )
          .join('') || '';

      if (!text.trim()) {
        continue;
      }

      segments.push({
        pid: para.pid,
        start_time: para.start_time,
        end_time: para.end_time,
        text: sanitizeText(text),
        speaker: para.speaker?.user_name,
        speaker_id: para.speaker?.user_id,
        avatar_url: para.speaker?.avatar_url,
      });
    } catch (error) {
      console.error('[Extractor] 转换段落失败:', error, para);
    }
  }

  return segments;
}

/**
 * 转换章节数据
 */
function convertChapter(chapter: {
  chapter_id: string;
  title: string;
  start_time: number;
  end_time: number;
  summary?: string;
}): Chapter | null {
  try {
    if (!chapter.chapter_id || !chapter.title) {
      return null;
    }

    return {
      id: chapter.chapter_id,
      title: sanitizeText(chapter.title),
      start_time: chapter.start_time,
      end_time: chapter.end_time,
      summary: chapter.summary ? sanitizeText(chapter.summary) : undefined,
    };
  } catch (error) {
    console.error('[Extractor] 转换章节失败:', error, chapter);
    return null;
  }
}

/**
 * 转换行动项数据
 */
function convertActionItem(item: {
  id: string;
  content: string;
  assignee?: string;
}): ActionItem | null {
  try {
    if (!item.content) {
      return null;
    }

    return {
      id: item.id,
      description: sanitizeText(item.content),
      assignee: item.assignee ? sanitizeText(item.assignee) : undefined,
    };
  } catch (error) {
    console.error('[Extractor] 转换行动项失败:', error, item);
    return null;
  }
}

/**
 * 转换会议成员数据
 */
function convertMeetingMember(member: {
  app_uid?: string;
  avatar_url?: string;
  user_name: string;
}): Participant | null {
  try {
    if (!member.user_name) {
      return null;
    }

    return {
      user_id: member.app_uid,
      user_name: sanitizeText(member.user_name),
      avatar_url: member.avatar_url,
    };
  } catch (error) {
    console.error('[Extractor] 转换会议成员失败:', error, member);
    return null;
  }
}

/**
 * 创建空的元数据对象
 */
function createEmptyMetadata(): MeetingMetadata {
  return {
    meeting_id: '',
    recording_id: '',
    title: '未命名会议',
  };
}

/**
 * 辅助函数：清理和转义文本（XSS 防护）
 */
export function sanitizeText(text: string): string {
  if (!text) return '';
  return text
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;')
    .trim();
}

/**
 * 格式化时间戳为可读格式
 */
export function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}



/**
 * 验证会议数据的完整性
 */
export function validateMeetingData(data: MeetingData): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!data.metadata?.meeting_id && !data.metadata?.recording_id) {
    errors.push('缺少会议 ID 或录制 ID');
  }

  if (!data.transcript || data.transcript.length === 0) {
    errors.push('没有转写数据');
  }

  if (!data.metadata?.title || data.metadata.title === '未命名会议') {
    errors.push('缺少会议标题');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// ==================== 新增 API 提取函数 ====================

/**
 * 从 get-full-summary API 响应中提取完整纪要
 */
export function extractFromFullSummary(
  response: GetFullSummaryResponse
): Partial<MeetingData> {
  if (!isGetFullSummaryResponse(response) || !response.data) {
    console.warn('[Extractor] 无效的 get-full-summary API 响应');
    return {};
  }

  return {
    full_summary: response.data,
  };
}

/**
 * 从 get-chapter API 响应中提取章节详情
 */
export function extractFromChapter(
  response: GetChapterResponse
): Partial<MeetingData> {
  if (!isGetChapterResponse(response) || !response.data) {
    console.warn('[Extractor] 无效的 get-chapter API 响应');
    return {};
  }

  const { data } = response;

  return {
    chapter_details: data.chapter_list
      ?.map(convertChapterDetail)
      .filter(Boolean) as ChapterDetail[],
  };
}

/**
 * 从 get-time-line API 响应中提取时间轴事件
 */
export function extractFromTimeLine(
  response: GetTimeLineResponse
): Partial<MeetingData> {
  if (!isGetTimeLineResponse(response) || !response.data) {
    console.warn('[Extractor] 无效的 get-time-line API 响应');
    return {};
  }

  const { data } = response;

  return {
    timeline: data.timeline_list
      ?.map(convertTimelineEvent)
      .filter(Boolean) as TimelineEvent[],
  };
}

/**
 * 从 get-mul-summary-and-todo API 的多个响应中提取数据
 * @param responses - 包含三种纪要类型响应的对象
 */
/**
 * 通用待办事项提取助手（新旧链路共用）
 * todo_status===2 且过滤缺少必填字段（todo_id/todo_name）的项
 * @param todo - get-mul-summary-and-todo / query-summary-and-note 的 data.todo
 * @returns 转换后的待办列表；状态未成功或数据缺失时返回 undefined
 */
function extractTodoItems(todo: TodoData | null | undefined): TodoItemData[] | undefined {
  if (!todo || todo.todo_status !== 2) {
    return undefined;
  }
  const items = (todo.todo_list || [])
    .filter((item) => item.todo_id && item.todo_name) // 确保必需字段存在
    .map((item) => ({
      todo_id: item.todo_id!,
      // 待办名称可能含 Markdown 加粗（如 **优化初筛系统**），UI 纯文本展示需剥离标记
      todo_name: stripMarkdownEmphasis(item.todo_name!),
      todo_time: item.todo_time || '',
      background: item.background || '',
      persons: item.persons || [],
      engine_type: item.engine_type || 0,
      sort_by: item.sort_by || 0,
    }));
  // 待办按 sort_by 升序排列（官方前端同口径）
  items.sort((a, b) => a.sort_by - b.sort_by);
  return items;
}

/**
 * 新版 query API 纪要包装结构解包
 * 正文可能位于 topic_summary，元信息（summary_status/lang/model_status/custom 文本）在包装层；
 * 直接结构（无 topic_summary 或 topic_summary 为空）原样返回。
 * 2026-12 适配：若载荷为 Markdown 形态（topic_summary.summary 非空且无 begin_summary/sub_points），
 * 将 Markdown 正文放入 custom_summary 字段供旧结构渲染器兜底展示（结构化字段为空）。
 */
function unwrapSummary(
  source: SummaryWrapperData | Partial<SummaryDataBase> | null | undefined
): Partial<SummaryDataBase> | undefined {
  if (!source) return undefined;

  const wrapper = source as SummaryWrapperData;
  const wrapperModelStatus = parseNumber(wrapper.model_status) ?? 0;
  const inner = wrapper.topic_summary;
  // 包装层自身的结构化内容（直接结构，无 topic_summary 包装）
  const directHasContent = !!(
    (source as Partial<SummaryDataBase>).begin_summary ||
    (source as Partial<SummaryDataBase>).end_summary ||
    ((source as Partial<SummaryDataBase>).sub_points &&
      (source as Partial<SummaryDataBase>).sub_points!.length > 0)
  );
  const innerHasContent = !!(
    inner &&
    (inner.begin_summary ||
      inner.end_summary ||
      (inner.sub_points && inner.sub_points.length > 0))
  );

  // Markdown 载荷：正文为 topic_summary.summary（或包装层 summary），无结构化字段
  const markdown = pickSummaryMarkdown(source);
  // 注意：结构化内容（直接或包装）存在时不得走 Markdown 分支，否则会压扁结构化数据
  if (markdown && !innerHasContent && !directHasContent) {
    return {
      begin_summary: '',
      sub_points: [],
      end_summary: '',
      // 旧结构渲染器（DeepSeekSummaryCard）会在无结构化字段时展示 custom_summary（HTML 路径）
      // 这里将 Markdown 转为安全的纯文本段落，避免被当作 HTML 注入
      custom_summary: markdownToSafeHtml(markdown),
      orig_custom_summary: '',
      summary_status: wrapper.summary_status ?? (wrapper as Partial<SummaryDataBase>).summary_status ?? 0,
      lang: wrapper.lang || '',
      model_status: wrapperModelStatus,
    };
  }

  if (inner && innerHasContent) {
    return {
      begin_summary: inner.begin_summary || '',
      sub_points: inner.sub_points || [],
      end_summary: inner.end_summary || '',
      custom_summary: wrapper.custom_summary || inner.custom_summary || '',
      orig_custom_summary:
        wrapper.orig_custom_summary || inner.orig_custom_summary || '',
      summary_status: parseNumber(wrapper.summary_status ?? inner.summary_status) ?? 0,
      lang: wrapper.lang || inner.lang || '',
      model_status: parseNumber(wrapper.model_status ?? inner.model_status) ?? 0,
    };
  }

  // 包装层存在但 topic_summary 无正文时，回退使用包装层自身字段
  return source as Partial<SummaryDataBase>;
}

/**
 * 将 Markdown 文本转为安全的 HTML 片段（仅供 custom_summary HTML 渲染路径兜底使用）
 * 仅做段落/换行转换，所有文本先经 HTML 转义，不解析任何原始标签
 * @param markdown - Markdown 正文
 * @returns 安全的 HTML 片段
 */
function markdownToSafeHtml(markdown: string): string {
  const escape = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const strip = (s: string) =>
    escape(stripMarkdownEmphasis(s.replace(/^#{1,6}\s*/, '')));
  const lines = markdown.split(/\r?\n/);
  const html: string[] = [];
  let inList = false;
  const closeList = () => {
    if (inList) {
      html.push('</ul>');
      inList = false;
    }
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      closeList();
      continue;
    }
    if (/^[-*+]\s+/.test(line)) {
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      html.push(`<li>${strip(line.replace(/^[-*+]\s+/, ''))}</li>`);
      continue;
    }
    closeList();
    if (/^---+$/.test(line)) {
      html.push('<hr>');
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = Math.min(6, heading[1].length + 2);
      html.push(`<h${level}>${escape(stripMarkdownEmphasis(heading[2]))}</h${level}>`);
      continue;
    }
    html.push(`<p>${strip(line)}</p>`);
  }
  closeList();
  return html.join('');
}

/**
 * 从官方模板纪要（智能总结）正文 markdown 解析「待办事项」章节
 * 仅作为结构化待办不可用时的兜底来源
 * @param markdown - official_template_summary 的 full_markdown
 * @returns 解析出的待办条目（无章节或无列表项时返回空数组）
 */
export function extractTodosFromMarkdown(markdown: string): TodoItemData[] {
  if (!markdown) return [];

  // 兼容「### 四、待办事项」「## 待办事项」「待办事项」等形态
  const headingRe =
    /^[ \t]*#{1,4}[ \t]*(?:[一二三四五六七八九十]+[、.．][ \t]*)?待办事项[ \t]*$/m;
  const bareRe =
    /^[ \t]*(?:[一二三四五六七八九十]+[、.．][ \t]*)?待办事项[ \t]*$/m;
  const match = headingRe.exec(markdown) || bareRe.exec(markdown);
  if (!match) return [];

  return parseTodoSectionFromMarkdown(
    markdown.slice(match.index + match[0].length)
  );
}

/**
 * 从 @ 后的片段中提取人名（按首字符类别确定边界）
 * - 中日韩起始（@张三 / @全体参会人员 / @施歌(华为)）：取开头连续的中日韩字符，后续正文不并入
 * - 英文或数字起始（@Rongzhi Gu / @xxj）：取连续的非中日韩字符（允许内部空格），到中日韩字符或句末标点结束
 */
const CJK_START_RE = /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/;
const CJK_NAME_RE = /^[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af·]+/;
const NON_CJK_NAME_RE = /^[^\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af，。；、,;]+/;

function extractPersonName(fragment: string): string {
  const trimmed = (fragment || '').trim();
  if (!trimmed) return '';
  if (CJK_START_RE.test(trimmed[0])) {
    const matched = trimmed.match(CJK_NAME_RE);
    return matched ? matched[0] : trimmed;
  }
  const matched = trimmed.match(NON_CJK_NAME_RE);
  return (matched ? matched[0] : trimmed)
    .replace(/[，。；、,;.\s]+$/, '')
    .trim();
}

/**
 * 解析待办章节内的列表项（遇到下一个标题即结束）
 */
function parseTodoSectionFromMarkdown(section: string): TodoItemData[] {
  const items: TodoItemData[] = [];
  const lines = section.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    // 章节边界：遇到新的标题（# 开头）即结束
    if (/^#{1,6}[ \t]/.test(line)) break;
    // 仅解析列表项（- / * / + / 数字.）
    const listMatch = line.match(/^(?:[-*+]|\d+[.、)])\s+(.+)$/);
    if (!listMatch) continue;

    const text = listMatch[1];
    // 先移除 markdown 加粗标记，便于人名边界处理
    const plain = text.replace(/\*\*/g, '');

    // 提取 @人名：@ 片段取到下一个 " @" 或行尾，支持含空格的英文/复合人名
    const persons: string[] = [];
    const personSegments: Array<{ at: string; rest: string }> = [];
    const atSegmentRe = /@([^@]*?)(?=\s+@|$)/g;
    let atMatch: RegExpExecArray | null;
    while ((atMatch = atSegmentRe.exec(plain)) !== null) {
      const fragment = atMatch[1];
      const person = extractPersonName(fragment);
      if (person && !persons.includes(person)) persons.push(person);
      // @ 片段中人名之后的内容保留在待办名称里（如「@张三 负责跟进」→ 保留「负责跟进」）
      personSegments.push({
        at: '@' + fragment,
        rest: person ? fragment.slice(fragment.indexOf(person) + person.length) : fragment,
      });
    }

    // 去掉 @人名（保留人名之后的正文）后作为待办名称
    let todoName = plain;
    for (const segment of personSegments) {
      todoName = todoName.replace(segment.at, segment.rest);
    }
    todoName = todoName.replace(/\s+/g, ' ').trim();
    if (!todoName) continue;

    items.push({
      todo_id: 'md-todo-' + (items.length + 1),
      todo_name: todoName,
      todo_time: '',
      background: '',
      persons,
      engine_type: 0,
      sort_by: items.length + 1,
    });
  }

  return items;
}

/**
 * 通用 AI 纪要数据提取函数
 * 从 Partial<SummaryDataBase> 源数据中提取并填充默认值
 */
function extractAISummary(source: Partial<SummaryDataBase> | undefined): SummaryDataBase | null {
  if (!source) return null;
  return {
    begin_summary: source.begin_summary || '',
    sub_points: (source.sub_points || []).map((point) => ({
      sub_point_title: point.sub_point_title,
      sub_point_vec_items: point.sub_point_vec_items || [],
    })),
    end_summary: source.end_summary || '',
    custom_summary: source.custom_summary || '',
    orig_custom_summary: source.orig_custom_summary || '',
    summary_status: source.summary_status || 0,
    lang: source.lang || '',
    model_status: source.model_status || 0,
  };
}

export function extractFromMulSummaryAndTodo(responses: {
  topicSummary?: GetMulSummaryAndTodoResponse;
  chapterSummary?: GetMulSummaryAndTodoResponse;
  speakerSummary?: GetMulSummaryAndTodoResponse;
}): Partial<MeetingData> {
  console.log('[Extractor] 🔍 开始提取 mulSummaryAndTodo 数据');
  console.log('[Extractor] 输入响应:', {
    hasTopicSummary: !!responses.topicSummary,
    hasChapterSummary: !!responses.chapterSummary,
    hasSpeakerSummary: !!responses.speakerSummary,
  });

  // 输出 topicSummary 的详细结构
  if (responses.topicSummary?.data) {
    console.log(
      '[Extractor] 🔍 topicSummary.data 包含的字段:',
      Object.keys(responses.topicSummary.data)
    );
  }

  const result: Partial<MeetingData> = {};

  // 提取主题纪要数据 (summary_type=8)
  if (responses.topicSummary?.data?.topic_summary) {
    const topicData = responses.topicSummary.data.topic_summary;
    console.log('[Extractor] 🔍 原始主题纪要数据:', {
      hasBeginSummary: !!topicData.begin_summary,
      beginSummaryLength: topicData.begin_summary?.length || 0,
      subPointsIsArray: Array.isArray(topicData.sub_points),
      subPointsCount: topicData.sub_points?.length || 0,
      subPointsRaw: topicData.sub_points,
      hasEndSummary: !!topicData.end_summary,
      endSummaryLength: topicData.end_summary?.length || 0,
      summaryStatus: topicData.summary_status,
    });

    result.topic_summary_data = {
      begin_summary: topicData.begin_summary || '',
      sub_points: topicData.sub_points || [],
      end_summary: topicData.end_summary || '',
      custom_summary: topicData.custom_summary || '',
      orig_custom_summary: topicData.orig_custom_summary || '',
      summary_status: topicData.summary_status || 0,
      lang: topicData.lang || '',
      model_status: topicData.model_status || 0,
    };
    console.log('[Extractor] ✅ 提取主题纪要数据:', {
      beginLength: result.topic_summary_data.begin_summary.length,
      pointsCount: result.topic_summary_data.sub_points.length,
      endLength: result.topic_summary_data.end_summary.length,
      status: result.topic_summary_data.summary_status,
    });
  } else {
    console.log('[Extractor] ⚠️ 未找到主题纪要数据', {
      hasResponse: !!responses.topicSummary,
      hasData: !!responses.topicSummary?.data,
      hasTopicSummary: !!responses.topicSummary?.data?.topic_summary,
    });
  }

  // 提取分章节纪要数据 (summary_type=1)
  if (responses.chapterSummary?.data?.chapter_summary) {
    const chapterData = responses.chapterSummary.data.chapter_summary;
    console.log('[Extractor] 🔍 原始分章节纪要数据:', {
      summaryListIsArray: Array.isArray(chapterData.summary_list),
      summaryListCount: chapterData.summary_list?.length || 0,
      summaryStatus: chapterData.summary_status,
    });

    result.chapter_summary_data = {
      summary_list:
        chapterData.summary_list?.map((item) => ({
          summary_id: item.summary_id,
          title: item.title || '',
          summary: item.summary,
        })) || [],
      custom_summary: chapterData.custom_summary || '',
      orig_custom_summary: chapterData.orig_custom_summary || '',
      summary_status: chapterData.summary_status || 0,
      lang: chapterData.lang || '',
      model_status: chapterData.model_status || 0,
    };
    console.log('[Extractor] ✅ 提取分章节纪要数据:', {
      chaptersCount: result.chapter_summary_data.summary_list.length,
      status: result.chapter_summary_data.summary_status,
    });
  } else {
    console.log('[Extractor] ⚠️ 未找到分章节纪要数据');
  }

  // 提取发言人观点数据 (summary_type=4)
  if (responses.speakerSummary?.data?.speaker_summary) {
    const speakerData = responses.speakerSummary.data.speaker_summary;
    console.log('[Extractor] 🔍 原始发言人观点数据:', {
      speakersOpinionsIsArray: Array.isArray(speakerData.speakers_opinions),
      speakersCount: speakerData.speakers_opinions?.length || 0,
      customSummaryLength: speakerData.custom_summary?.length || 0,
      summaryStatus: speakerData.summary_status,
    });

    result.speaker_summary_data = {
      speakers_opinions: speakerData.speakers_opinions || [],
      custom_summary: speakerData.custom_summary || '',
      orig_custom_summary: speakerData.orig_custom_summary || '',
      summary_status: speakerData.summary_status || 0,
      lang: speakerData.lang || '',
      model_status: speakerData.model_status || 0,
    };
    console.log('[Extractor] ✅ 提取发言人观点数据:', {
      speakersCount: result.speaker_summary_data.speakers_opinions.length,
      customSummaryLength: result.speaker_summary_data.custom_summary.length,
      status: result.speaker_summary_data.summary_status,
    });
  } else {
    console.log('[Extractor] ⚠️ 未找到发言人观点数据', {
      hasResponse: !!responses.speakerSummary,
      hasData: !!responses.speakerSummary?.data,
      hasSpeakerSummary: !!responses.speakerSummary?.data?.speaker_summary,
    });
  }

  // 提取待办事项数据 (仅 summary_type=4)
  if (responses.speakerSummary?.data?.todo) {
    const todoData = responses.speakerSummary.data.todo;
    console.log('[Extractor] 🔍 原始待办事项数据:', {
      hasTodoList: !!todoData.todo_list,
      todoListIsArray: Array.isArray(todoData.todo_list),
      todoListCount: todoData.todo_list?.length || 0,
      todoStatus: todoData.todo_status,
      todoListRaw: todoData.todo_list,
    });

    if (todoData.todo_status === 2) {
      result.todo_items = extractTodoItems(todoData);
      console.log('[Extractor] ✅ 提取待办事项数据:', {
        todoCount: result.todo_items?.length || 0,
        todoStatus: todoData.todo_status,
      });
    } else {
      console.log('[Extractor] ⚠️ 待办事项状态不是成功状态:', {
        todoStatus: todoData.todo_status,
        expected: 2,
      });
    }
  } else {
    console.log('[Extractor] ⚠️ 未找到待办事项数据', {
      hasResponse: !!responses.speakerSummary,
      hasData: !!responses.speakerSummary?.data,
      hasTodo: !!responses.speakerSummary?.data?.todo,
    });
  }

  // 为了向后兼容，将旧的 todo_list 也提取出来
  if (responses.speakerSummary?.data?.todo_list) {
    result.todo_list = responses.speakerSummary.data.todo_list
      .map(convertTodoItem)
      .filter(Boolean) as TodoItem[];
    console.log('[Extractor] ✅ 提取待办事项数据 (旧格式):', {
      todoCount: result.todo_list.length,
    });
  }

  // 提取 DeepSeek 纪要数据
  console.log('[Extractor] 🔍 检查 DeepSeek 纪要数据:', {
    hasTopicSummary: !!responses.topicSummary,
    hasTopicSummaryData: !!responses.topicSummary?.data,
    hasDeepSeekSummary: !!responses.topicSummary?.data?.deepseek_summary,
    hasDeepSeekR1Summary: !!responses.topicSummary?.data?.ds_r1_summary,
  });

  // DeepSeek 数据结构：
  // {
  //   deepseek_summary: {
  //     data_type: 1,
  //     summary_status: 2,  ← 状态在外层
  //     topic_summary: { ... },  ← 内容在这里
  //     lang: "default",
  //     ...
  //   }
  // }
  let deepseekWrapper = null;
  let sourceFieldName = '';

  if (responses.topicSummary?.data?.ds_r1_summary) {
    deepseekWrapper = responses.topicSummary.data.ds_r1_summary as any;
    sourceFieldName = 'ds_r1_summary';
  } else if (responses.topicSummary?.data?.deepseek_summary) {
    deepseekWrapper = responses.topicSummary.data.deepseek_summary as any;
    sourceFieldName = 'deepseek_summary';
  }

  if (deepseekWrapper) {
    // 内容在 topic_summary 下，状态在外层
    const deepseekContent = deepseekWrapper.topic_summary || deepseekWrapper;

    console.log(
      `[Extractor] 🔍 原始 DeepSeek 纪要数据（来源：${sourceFieldName}）:`,
      {
        subPointsCount: deepseekContent.sub_points?.length || 0,
        summaryStatusOuter: deepseekWrapper.summary_status, // 外层状态
        summaryStatusInner: deepseekContent.summary_status, // 内层状态（可能不存在）
        hasBeginSummary: !!deepseekContent.begin_summary,
        hasEndSummary: !!deepseekContent.end_summary,
        hasCustomSummary: !!deepseekWrapper.custom_summary,
        hasOrigCustomSummary: !!deepseekWrapper.orig_custom_summary,
      }
    );

    result.deepseek_summary_data = {
      begin_summary: deepseekContent.begin_summary || '',
      sub_points: (deepseekContent.sub_points || []).map((point: any) => ({
        sub_point_title: point.sub_point_title,
        sub_point_vec_items: point.sub_point_vec_items || [],
      })),
      end_summary: deepseekContent.end_summary || '',
      custom_summary: deepseekWrapper.custom_summary || '', // 从外层获取
      orig_custom_summary: deepseekWrapper.orig_custom_summary || '', // 从外层获取
      summary_status: deepseekWrapper.summary_status || 0, // 从外层获取
      lang: deepseekWrapper.lang || '',
      model_status: deepseekWrapper.model_status || 0,
    };

    console.log('[Extractor] ✅ DeepSeek 纪要提取完成:', {
      pointsCount: result.deepseek_summary_data.sub_points.length,
      status: result.deepseek_summary_data.summary_status,
      hasCustomSummary: !!result.deepseek_summary_data.custom_summary,
    });
  } else {
    console.log('[Extractor] ⚠️ 未找到 DeepSeek 纪要数据');
  }

  // 提取模板纪要数据（2026-12：Markdown 载荷；兼容旧结构回退）
  const templateResult = extractTemplateSummary(
    responses.topicSummary?.data?.template_summary
  );
  if (templateResult) {
    result.template_summary_data = templateResult;
    console.log('[Extractor] ✅ 模板纪要提取完成:', {
      markdownLength: templateResult.summary.length,
      status: templateResult.summary_status,
    });
  }

  // 提取纪要偏好（2026-12：仅元信息 { hunyuan }，表示默认纪要类型，不是纪要内容）
  const preferences = responses.topicSummary?.data?.summary_preferences;
  if (preferences && typeof preferences.hunyuan === 'number') {
    result.summary_preferences = { hunyuan: preferences.hunyuan };
  }

  // 提取 DSV3 纪要数据
  const dsv3Result = extractAISummary(responses.topicSummary?.data?.dsv3_summary as Partial<SummaryDataBase> | undefined);
  if (dsv3Result) {
    result.dsv3_summary_data = dsv3Result;
    console.log('[Extractor] ✅ DSV3 纪要提取完成:', {
      pointsCount: dsv3Result.sub_points.length,
      status: dsv3Result.summary_status,
    });
  }

  // 提取 QW 纪要数据
  const qwResult = extractAISummary(responses.topicSummary?.data?.qw_summary as Partial<SummaryDataBase> | undefined);
  if (qwResult) {
    result.qw_summary_data = qwResult;
    console.log('[Extractor] ✅ QW 纪要提取完成:', {
      pointsCount: qwResult.sub_points.length,
      status: qwResult.summary_status,
    });
  }

  // 提取元宝纪要数据（2026-12：topic_summary.summary 为 Markdown，model_version=2）
  const yuanbaoResult = extractYuanbaoSummary(
    responses.topicSummary?.data?.yuanbao_summary
  );
  if (yuanbaoResult) {
    result.yuanbao_summary_data = yuanbaoResult;
    console.log('[Extractor] ✅ 元宝纪要提取完成:', {
      markdownLength: yuanbaoResult.summary.length,
      status: yuanbaoResult.summary_status,
      modelVersion: yuanbaoResult.model_version,
    });
  }

  return result;
}

// ==================== 2026-12 新结构提取函数 ====================

/**
 * 提取模板纪要（Markdown 载荷）
 * 优先 summary（Markdown）；缺失时用旧结构（begin_summary/sub_points）转 Markdown 回退
 * @param source - get-mul-summary-and-todo / query-summary-and-note 的 template_summary
 * @returns 模板纪要数据；无正文时返回 undefined
 */
export function extractTemplateSummary(
  source: Partial<TemplateSummaryData> | SummaryWrapperData | null | undefined
): TemplateSummaryData | undefined {
  if (!source) return undefined;
  const markdown = pickSummaryMarkdown(source);
  const status = source.summary_status ?? 0;
  // 状态成功但正文为空：视为未生成，避免渲染空卡
  if (!markdown && status !== 2) return undefined;
  return {
    summary: markdown,
    draft_summary: (source as Partial<TemplateSummaryData>).draft_summary || '',
    custom_summary: (source as Partial<TemplateSummaryData>).custom_summary || '',
    orig_custom_summary: (source as Partial<TemplateSummaryData>).orig_custom_summary || '',
    summary_status: status,
    lang: source.lang || '',
    summary_template_id: source.summary_template_id,
    summary_template_title: source.summary_template_title,
  };
}

/**
 * 提取元宝纪要（Markdown 载荷，正文在 topic_summary.summary）
 * @param source - get-mul-summary-and-todo / query-summary-and-note 的 yuanbao_summary
 * @returns 元宝纪要数据；无正文时返回 undefined
 */
export function extractYuanbaoSummary(
  source:
    | {
        topic_summary?: Partial<TemplateSummaryData> &
          Partial<SummaryDataBase> & { model_version?: number };
        topic_summary_switch?: boolean;
        summary_status?: number;
        lang?: string;
        custom_summary?: string;
        orig_custom_summary?: string;
        summary_template_id?: string;
        summary_template_title?: string;
        [key: string]: unknown;
      }
    | SummaryWrapperData
    | null
    | undefined
): YuanbaoSummaryData | undefined {
  if (!source) return undefined;
  const inner = source.topic_summary as
    | (Partial<TemplateSummaryData> & Partial<SummaryDataBase> & { model_version?: number })
    | undefined;
  const markdown =
    (inner && pickSummaryMarkdown(inner)) || pickSummaryMarkdown(source as SummaryWrapperData);
  const status =
    inner?.summary_status ?? (source as { summary_status?: number }).summary_status ?? 0;
  if (!markdown && status !== 2) return undefined;
  return {
    summary: markdown,
    model_version: inner?.model_version
      ?? (source as { model_version?: number }).model_version,
    custom_summary:
      inner?.custom_summary || (source as { custom_summary?: string }).custom_summary || '',
    orig_custom_summary:
      inner?.orig_custom_summary ||
      (source as { orig_custom_summary?: string }).orig_custom_summary ||
      '',
    summary_status: status,
    lang: inner?.lang || (source as { lang?: string }).lang || '',
    summary_template_id:
      inner?.summary_template_id || (source as { summary_template_id?: string }).summary_template_id,
    summary_template_title:
      inner?.summary_template_title ||
      (source as { summary_template_title?: string }).summary_template_title,
  };
}

/**
 * 提取图文总结（结构化 JSON 载荷）
 * @param response - query-summary-and-note API 响应
 * @returns 图文总结数据；未生成或无内容时返回 undefined
 */
export function extractGraphicSummary(
  response: QuerySummaryAndNoteResponse
): GraphicTemplateSummaryData | undefined {
  if (!isQuerySummaryAndNoteResponse(response) || !response.data) {
    return undefined;
  }
  const g = response.data.graphic_template_summary;
  if (!g || g.status !== 2 || !g.summary_infos || g.summary_infos.length === 0) {
    return undefined;
  }
  const parsed = parseGraphicContent(g.summary_infos[0].content);
  const hasContent =
    parsed.components.length > 0 || parsed.theme || parsed.description || parsed.rawText;
  if (!hasContent) return undefined;
  return {
    summary_template_id: g.summary_template_id || '',
    summary_template_title: g.summary_template_title || '图文总结',
    theme: parsed.theme,
    description: parsed.description,
    speaker: parsed.speaker,
    components: parsed.components,
    raw_text: parsed.rawText,
    spkn_meta: g.spkn_meta,
    skeleton_text: g.skeleton_text,
    status: g.status,
    lang: g.lang || '',
  };
}

/**
 * 归一化 summary_infos[].replaces
 * loadingImage 保留 id/url/desc/width/height（丢弃空 content 与 type）
 * loadingGraphic 保留 id/content/desc（丢弃 url/type/width/height）
 * 其他 display 不落库
 */
export function normalizeSummaryReplaces(
  replaces: unknown
): SummaryReplacement[] | undefined {
  if (!Array.isArray(replaces)) return undefined;
  const result: SummaryReplacement[] = [];
  for (const raw of replaces) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const display = typeof r.display === 'string' ? r.display : '';
    const id = typeof r.id === 'string' ? r.id : '';
    const rawMedias = Array.isArray(r.multimedias) ? r.multimedias : [];
    if (display === 'loadingImage') {
      const multimedias = rawMedias
        .filter((m: unknown): m is Record<string, unknown> => !!m && typeof m === 'object')
        .map((m) => ({
          id: typeof m.id === 'string' ? m.id : undefined,
          url: typeof m.url === 'string' && m.url.trim() !== '' ? m.url : undefined,
          desc: typeof m.desc === 'string' ? m.desc : undefined,
          width: typeof m.width === 'number' ? m.width : parseNumber(m.width),
          height: typeof m.height === 'number' ? m.height : parseNumber(m.height),
        }))
        .filter((m) => !!m.url);
      if (multimedias.length > 0) {
        result.push({ id, display, multimedias });
      }
      continue;
    }
    if (display === 'loadingGraphic') {
      const multimedias = rawMedias
        .filter((m: unknown): m is Record<string, unknown> => !!m && typeof m === 'object')
        .map((m) => ({
          id: typeof m.id === 'string' ? m.id : undefined,
          content: typeof m.content === 'string' ? m.content : '',
          desc: typeof m.desc === 'string' ? m.desc : undefined,
        }))
        .filter(
          (m) =>
            m.content.trim() !== '' ||
            (typeof m.desc === 'string' && m.desc.trim() !== '')
        );
      if (multimedias.length > 0) {
        result.push({ id, display, multimedias });
      }
    }
  }
  return result.length > 0 ? result : undefined;
}

/**
 * 由 loadingGraphic 的 multimedia.content 解析内嵌图文总结
 * 元信息继承所属 official_template_summary（status/lang/spkn_meta/title）
 */
export function parseEmbeddedGraphic(
  official: OfficialTemplateSummaryData,
  multimedia: SummaryMultimedia
): GraphicTemplateSummaryData | undefined {
  const content = typeof multimedia.content === 'string' ? multimedia.content : '';
  if (!content.trim()) return undefined;
  const parsed = parseGraphicContent(content);
  if (parsed.components.length === 0) return undefined;
  const desc = typeof multimedia.desc === 'string' ? multimedia.desc.trim() : '';
  return {
    summary_template_id: '',
    summary_template_title: desc || official.summary_template_title || '图文总结',
    theme: parsed.theme,
    description: parsed.description,
    speaker: parsed.speaker,
    components: parsed.components,
    raw_text: parsed.rawText,
    spkn_meta: official.spkn_meta,
    status: official.status,
    lang: official.lang,
  };
}

/**
 * 从单个图文总结的 todos 块提取待办
 */
export function extractTodosFromGraphicSummary(
  graphic: GraphicTemplateSummaryData | undefined
): TodoItemData[] {
  if (!graphic) return [];
  const result: TodoItemData[] = [];
  const seen = new Set<string>();
  for (const component of graphic.components) {
    if (component.type !== 'todos' || !Array.isArray(component.items)) continue;
    for (const item of component.items) {
      const task = stripMarkdownEmphasis(item.task || '');
      if (!task) continue;
      const owners = Array.isArray(item.owners)
        ? item.owners.filter((o: unknown): o is string => typeof o === 'string')
        : [];
      const key = task + '|' + owners.join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({
        todo_id: `graphic-todo-${result.length + 1}`,
        todo_name: task,
        todo_time: typeof item.deadline === 'string' ? item.deadline : '',
        background: '',
        persons: owners,
        engine_type: 0,
        sort_by: result.length + 1,
        done: typeof item.done === 'boolean' ? item.done : undefined,
      });
    }
  }
  return result;
}

/**
 * 合并多个图文总结（顶层 + 内嵌）中的 todos，按 task+owners 去重
 */
export function extractTodosFromGraphicSummaries(
  graphics: GraphicTemplateSummaryData[]
): TodoItemData[] {
  const result: TodoItemData[] = [];
  const seen = new Set<string>();
  for (const graphic of graphics) {
    for (const todo of extractTodosFromGraphicSummary(graphic)) {
      const key = todo.todo_name + '|' + todo.persons.join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({
        ...todo,
        todo_id: `graphic-todo-${result.length + 1}`,
        sort_by: result.length + 1,
      });
    }
  }
  return result;
}

/** 规范化待办文本（用于跨来源相似度匹配） */
export function normalizeTodoMatchText(text: string): string {
  return stripMarkdownEmphasis(text || '')
    .replace(/@/g, '')
    .replace(/[\s\p{P}]+/gu, '')
    .toLowerCase();
}

function todoBigrams(normalized: string): Set<string> {
  const grams = new Set<string>();
  for (let i = 0; i < normalized.length - 1; i++) {
    grams.add(normalized.slice(i, i + 2));
  }
  return grams;
}

/** 字符 bigram Jaccard 相似度（0~1） */
export function todoMatchSimilarity(a: string, b: string): number {
  const na = normalizeTodoMatchText(a);
  const nb = normalizeTodoMatchText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.length < 2 || nb.length < 2) return 0;
  const aGrams = todoBigrams(na);
  const bGrams = todoBigrams(nb);
  let intersection = 0;
  for (const gram of aGrams) {
    if (bGrams.has(gram)) intersection++;
  }
  const union = aGrams.size + bGrams.size - intersection;
  return union > 0 ? intersection / union : 0;
}

/**
 * 合并图文 todos 与正文 markdown 兜底待办
 * 规范化文本后完全相同即匹配；否则按 bigram Jaccard 降序贪心一对一匹配（阈值 0.4）
 * 匹配项保留图文 owners/deadline 并用正文文本补全 todo_name；未匹配项各自保留
 */
export function mergeTodoFallbacks(
  graphicItems: TodoItemData[],
  markdownItems: TodoItemData[]
): TodoItemData[] {
  if (graphicItems.length === 0) return markdownItems.map((item) => ({ ...item }));
  if (markdownItems.length === 0) return graphicItems.map((item) => ({ ...item }));
  const pairs: Array<{ score: number; gi: number; mi: number }> = [];
  for (let gi = 0; gi < graphicItems.length; gi++) {
    for (let mi = 0; mi < markdownItems.length; mi++) {
      const score = todoMatchSimilarity(
        graphicItems[gi].todo_name,
        markdownItems[mi].todo_name
      );
      if (score >= 0.4) pairs.push({ score, gi, mi });
    }
  }
  pairs.sort((a, b) => b.score - a.score || a.gi - b.gi || a.mi - b.mi);
  const usedG = new Set<number>();
  const usedM = new Set<number>();
  const matchByGraphic = new Map<number, number>();
  for (const pair of pairs) {
    if (usedG.has(pair.gi) || usedM.has(pair.mi)) continue;
    usedG.add(pair.gi);
    usedM.add(pair.mi);
    matchByGraphic.set(pair.gi, pair.mi);
  }
  const merged: TodoItemData[] = graphicItems.map((g, gi) => {
    const mi = matchByGraphic.get(gi);
    if (mi === undefined) return { ...g };
    const m = markdownItems[mi];
    return {
      ...g,
      todo_name: m.todo_name || g.todo_name,
      persons: g.persons.length > 0 ? g.persons : m.persons,
      todo_time: g.todo_time || m.todo_time,
      background: g.background || m.background,
    };
  });
  const unmatchedMarkdown = markdownItems.filter((_, mi) => !usedM.has(mi));
  return [...merged, ...unmatchedMarkdown].map((item, index) => ({
    ...item,
    sort_by: index + 1,
  }));
}

/**
 * 从 get-smart-topic API 响应中提取智能话题
 */
export function extractFromSmartTopic(
  response: GetSmartTopicResponse
): Partial<MeetingData> {
  console.log('[Extractor] 🔖 处理 get-smart-topic 响应:', response);

  if (!isGetSmartTopicResponse(response) || !response.data) {
    console.warn('[Extractor] 无效的 get-smart-topic API 响应');
    console.warn('[Extractor] 响应验证:', {
      isValid: isGetSmartTopicResponse(response),
      hasData: !!response.data,
      response,
    });
    return {};
  }

  const { data } = response;

  console.log('[Extractor] topic_infos 数量:', data.topic_infos?.length || 0);
  console.log('[Extractor] topic_status:', data.topic_status);

  const topics = data.topic_infos
    ?.map(convertSmartTopic)
    .filter(Boolean) as SmartTopic[];

  console.log('[Extractor] 转换后的话题数量:', topics?.length || 0);

  return {
    smart_topics: topics,
  };
}

/**
 * 从 get-multi-record-file API 响应中提取录制文件
 */
export function extractFromMultiRecordFile(
  response: GetMultiRecordFileResponse
): Partial<MeetingData> {
  if (!isGetMultiRecordFileResponse(response) || !response.data) {
    console.warn('[Extractor] 无效的 get-multi-record-file API 响应');
    return {};
  }

  const { data } = response;

  return {
    recording_files: data.file_list
      ?.map(convertRecordingFile)
      .filter(Boolean) as RecordingFile[],
  };
}

// ==================== 转换函数 ====================

/**
 * 转换章节详情数据
 */
function convertChapterDetail(chapter: {
  chapter_id: string;
  title: string;
  start_time: string | number;
  end_time?: string | number;
  summary?: string;
  chapter_type?: number;
  origin_title?: string;
  orig_title?: string;
  cover_url?: string;
  lang?: string;
}): ChapterDetail | null {
  try {
    const startTime = parseNumber(chapter.start_time);
    if (!chapter.chapter_id || !chapter.title || startTime === undefined) {
      return null;
    }
    const endTime = parseNumber(chapter.end_time);

    return {
      chapter_id: chapter.chapter_id,
      title: sanitizeText(chapter.title),
      start_time: startTime,
      end_time: endTime !== undefined && endTime > 0 ? endTime : undefined,
      summary: chapter.summary ? sanitizeText(chapter.summary) : undefined,
      chapter_type: chapter.chapter_type,
      origin_title: chapter.origin_title || chapter.orig_title
        ? sanitizeText(chapter.origin_title || chapter.orig_title || '')
        : undefined,
      cover_url: chapter.cover_url || undefined,
      lang: chapter.lang,
    };
  } catch (error) {
    console.error('[Extractor] 转换章节详情失败:', error, chapter);
    return null;
  }
}

/**
 * 转换时间轴事件数据
 */
function convertTimelineEvent(event: {
  event_id: string;
  event_time: number;
  event_type: number;
  event_title: string;
  event_content?: string;
  participants?: string[];
}): TimelineEvent | null {
  try {
    if (!event.event_id || !event.event_title) {
      return null;
    }

    return {
      event_id: event.event_id,
      event_time: event.event_time,
      event_type: event.event_type,
      event_title: sanitizeText(event.event_title),
      event_content: event.event_content
        ? sanitizeText(event.event_content)
        : undefined,
      participants: event.participants,
    };
  } catch (error) {
    console.error('[Extractor] 转换时间轴事件失败:', error, event);
    return null;
  }
}

/**
 * 转换待办事项数据
 */
function convertTodoItem(item: {
  todo_id?: string;
  content: string;
  assignee?: string;
  assignee_id?: string;
  due_date?: string;
  status?: number;
  priority?: number;
  create_time?: number;
}): TodoItem | null {
  try {
    if (!item.content) {
      return null;
    }

    return {
      todo_id: item.todo_id || `todo-${Date.now()}-${Math.random()}`,
      content: sanitizeText(item.content),
      assignee: item.assignee ? sanitizeText(item.assignee) : undefined,
      assignee_id: item.assignee_id,
      due_date: item.due_date,
      status: item.status,
      priority: item.priority,
      create_time: item.create_time,
    };
  } catch (error) {
    console.error('[Extractor] 转换待办事项失败:', error, item);
    return null;
  }
}

/**
 * 转换智能话题数据
 */
function convertSmartTopic(topic: {
  topic_id: string;
  topic_name: string;
  start_time: string;
  end_time: string;
  percentage: number;
  scope: Array<{
    pid: string;
    start_time: string;
    end_time: string;
  }>;
  orig_name?: string;
}): SmartTopic | null {
  try {
    if (!topic.topic_id || !topic.topic_name) {
      return null;
    }

    return {
      topic_id: topic.topic_id,
      topic_name: sanitizeText(topic.topic_name),
      start_time: topic.start_time,
      end_time: topic.end_time,
      percentage: topic.percentage,
      scope: topic.scope || [],
      orig_name: topic.orig_name,
    };
  } catch (error) {
    console.error('[Extractor] 转换智能话题失败:', error, topic);
    return null;
  }
}

/**
 * 转换录制文件数据
 */
function convertRecordingFile(file: {
  file_id: string;
  file_type: string;
  file_name: string;
  file_size?: number;
  download_url?: string;
  duration?: number;
  format?: string;
  quality?: string;
}): RecordingFile | null {
  try {
    if (!file.file_id || !file.file_name) {
      return null;
    }

    return {
      file_id: file.file_id,
      file_type: file.file_type,
      file_name: sanitizeText(file.file_name),
      file_size: file.file_size,
      download_url: file.download_url,
      duration: file.duration,
      format: file.format,
      quality: file.quality,
    };
  } catch (error) {
    console.error('[Extractor] 转换录制文件失败:', error, file);
    return null;
  }
}

// ==================== UI 展示数据提取函数 ====================

/**
 * 从 get-smart-topic API 响应中提取智能话题（用于 UI 展示）
 * @param response - get-smart-topic API 响应
 * @returns 智能话题列表，按占比从高到低排序
 */
export function extractTopicInfos(
  response: GetSmartTopicResponse
): TopicInfo[] {
  if (!isGetSmartTopicResponse(response) || !response.data?.topic_infos) {
    console.warn('[Extractor] 无效的 get-smart-topic 响应或缺少 topic_infos');
    return [];
  }

  // 官方在 model_status=2 时判定"无法生成话题"
  if (response.data.model_status === 2) {
    console.log('[Extractor] 智能话题 model_status=2（无法生成），跳过提取');
    return [];
  }

  // 批量归一化百分比量级（同批占比之和 ≈1 判定为小数口径并整批 ×100）
  const rawPercentages = response.data.topic_infos.map((t) => t.percentage);
  const normalized = normalizePercentages(rawPercentages);

  const topics = response.data.topic_infos
    .map((topic, idx) => {
      const startTime = parseNumber(topic.start_time);
      const endTime = parseNumber(topic.end_time);

      // 验证必需字段
      if (!topic.topic_id || !topic.topic_name || !startTime || !endTime) {
        console.warn('[Extractor] 话题数据缺少必需字段，已跳过:', topic);
        return null;
      }
      // 计算时长
      const duration = endTime - startTime;
      if (duration < 0) {
        console.warn('[Extractor] 话题时长为负数，已跳过:', {
          topic_id: topic.topic_id,
          startTime,
          endTime,
          duration,
        });
        return null;
      }

      return {
        id: topic.topic_id,
        name: topic.topic_name,
        duration,
        percentage: normalized[idx] ?? 0,
        startTime,
        endTime,
      };
    })
    .filter((topic): topic is TopicInfo => topic !== null);

  // 按占比从高到低排序
  topics.sort((a, b) => b.percentage - a.percentage);

  console.log('[Extractor] 提取智能话题数据:', {
    count: topics.length,
    topics: topics.map((t) => ({ name: t.name, percentage: t.percentage })),
  });

  return topics;
}

/**
 * 从 get-time-line API 响应中提取参会人员发言时长（用于 UI 展示）
 * @param response - get-time-line API 响应
 * @returns 参会人员发言统计列表，按发言时长从高到低排序
 */
export function extractParticipantSpeakingTimes(
  response: GetTimeLineResponse
): ParticipantSpeakingTime[] {
  if (!isGetTimeLineResponse(response) || !response.data?.timelines) {
    console.warn('[Extractor] 无效的 get-time-line 响应或缺少 timelines');
    return [];
  }

  // 第一步：提取基本数据并计算总时长
  const rawData: Array<{
    id: string;
    name: string;
    avatarUrl?: string;
    totalTime: number;
  }> = [];
  let totalTime = 0;

  for (const p of response.data.timelines) {
    const time = parseNumber(p.total_time);

    // 验证必需字段
    if (!p.user_id || !p.user_name || time === undefined || time < 0) {
      console.warn('[Extractor] 参会人员数据缺少必需字段，已跳过:', p);
      continue;
    }

    rawData.push({
      id: p.user_id,
      name: p.user_name,
      avatarUrl: p.avatar_url,
      totalTime: time,
    });
    totalTime += time;
  }

  // 第二步：计算占比
  const result: ParticipantSpeakingTime[] = rawData.map((p) => ({
    id: p.id,
    name: p.name,
    avatarUrl: p.avatarUrl,
    totalTime: p.totalTime,
    percentage: totalTime > 0 ? (p.totalTime / totalTime) * 100 : 0,
  }));

  // 第三步：按发言时长从高到低排序
  result.sort((a, b) => b.totalTime - a.totalTime);

  console.log('[Extractor] 提取参会人员发言时长:', {
    count: result.length,
    totalTime,
  });

  return result;
}

/**
 * 从 get-chapter API 响应中提取会议章节（用于 UI 展示，增强版）
 * @param response - get-chapter API 响应
 * @param meetingDuration - 会议总时长（毫秒）
 * @returns 会议章节列表，按开始时间排序
 */
export function extractChapterInfos(
  response: GetChapterResponse,
  meetingDuration: number
): ChapterInfo[] {
  if (!isGetChapterResponse(response) || !response.data?.chapter_list) {
    console.warn('[Extractor] 无效的 get-chapter 响应或缺少 chapter_list');
    return [];
  }

  // 第一步：提取并校验必需字段，映射为 Chapter（get-chapter 不返回 end_time，占位 0）
  const chapters: Chapter[] = [];
  const chapterDetails: ChapterDetail[] = [];
  for (const ch of response.data.chapter_list) {
    const startTime = parseNumber(ch.start_time);
    if (!ch.chapter_id || !ch.title || startTime === undefined || startTime < 0) {
      console.warn('[Extractor] 章节数据缺少必需字段或时间异常，已跳过:', ch);
      continue;
    }
    chapters.push({
      id: ch.chapter_id,
      title: ch.title,
      start_time: startTime,
      end_time: 0, // get-chapter 不返回 end_time；时长由 buildChapterInfos 按相邻章节推算
      summary: ch.summary,
    });
    chapterDetails.push({ ...ch, start_time: startTime } as ChapterDetail);
  }

  // 第二步：委托统一派生实现（排序、endTime 补齐、duration/percentage、coverUrl 回填）
  return buildChapterInfos(chapters, { meetingDuration, chapterDetails });
}
// ==================== 新版页面 API 提取函数 ====================

/**
 * 从 query-summary-and-note API 响应中提取官方模板纪要
 * 返回 LLM 生成的 Markdown 格式内容
 */
export function extractFromQuerySummaryAndNote(
  response: QuerySummaryAndNoteResponse
): {
  official_template_summary_data?: OfficialTemplateSummaryData;
  graphic_template_summary_data?: GraphicTemplateSummaryData;
  summary_version?: number;
  todo_items?: TodoItemData[];
  todo_items_from_graphic?: TodoItemData[];
  todo_items_from_markdown?: TodoItemData[]; // 正文「待办事项」章节兜底（结构化待办优先）
  deepseek_summary_data?: SummaryDataBase;
  template_summary_data?: TemplateSummaryData;
  yuanbao_summary_data?: YuanbaoSummaryData;
} {
  if (!isQuerySummaryAndNoteResponse(response) || !response.data) {
    console.warn('[Extractor] 无效的 query-summary-and-note API 响应');
    return {};
  }

  const { data } = response;
  const result: {
    official_template_summary_data?: OfficialTemplateSummaryData;
    graphic_template_summary_data?: GraphicTemplateSummaryData;
    summary_version?: number;
    todo_items?: TodoItemData[];
    todo_items_from_graphic?: TodoItemData[];
    todo_items_from_markdown?: TodoItemData[];
    deepseek_summary_data?: SummaryDataBase;
    template_summary_data?: TemplateSummaryData;
    yuanbao_summary_data?: YuanbaoSummaryData;
  } = {};

  // 提取版本号
  if (data.summary_version !== undefined) {
    result.summary_version = data.summary_version;
  }

  // 提取待办事项（新版页面，与旧链路 data.todo 结构相同）
  if (data.todo) {
    const todoItems = extractTodoItems(data.todo);
    if (todoItems) {
      result.todo_items = todoItems;
      console.log('[Extractor] ✅ 从 query-summary-and-note 提取待办事项:', {
        todoCount: todoItems.length,
      });
    } else {
      console.log('[Extractor] ⚠️ query-summary-and-note 待办状态未成功:', {
        todoStatus: data.todo.todo_status,
        expected: 2,
      });
    }
  } else {
    console.log('[Extractor] ⚠️ query-summary-and-note 未返回待办数据');
  }

  // 提取 DeepSeek 纪要（包装结构，正文在 topic_summary；Markdown 载荷时经 unwrapSummary 兜底）
  const deepseekUnwrapped = unwrapSummary(data.deepseek_summary);
  if (deepseekUnwrapped) {
    const ai = extractAISummary(deepseekUnwrapped);
    if (ai) {
      result.deepseek_summary_data = ai;
      console.log('[Extractor] ✅ 从 query-summary-and-note 提取 DeepSeek 纪要:', {
        summaryStatus: ai.summary_status,
        subPointsCount: ai.sub_points.length,
      });
    }
  }

  // 提取模板纪要与元宝纪要（2026-12：Markdown 载荷）
  const template = extractTemplateSummary(data.template_summary);
  if (template) {
    result.template_summary_data = template;
    console.log('[Extractor] ✅ 从 query-summary-and-note 提取模板纪要:', {
      markdownLength: template.summary.length,
      status: template.summary_status,
    });
  }
  const yuanbao = extractYuanbaoSummary(data.yuanbao_summary as SummaryWrapperData | null);
  if (yuanbao) {
    result.yuanbao_summary_data = yuanbao;
    console.log('[Extractor] ✅ 从 query-summary-and-note 提取元宝纪要:', {
      markdownLength: yuanbao.summary.length,
      status: yuanbao.summary_status,
    });
  }

  // 提取图文总结（结构化 JSON 载荷）
  const graphic = extractGraphicSummary(response);
  if (graphic) {
    result.graphic_template_summary_data = graphic;
    console.log('[Extractor] ✅ 提取图文总结:', {
      theme: graphic.theme,
      componentsCount: graphic.components.length,
    });
  }

  // 提取官方模板纪要
  const ots = data.official_template_summary;
  if (
    ots &&
    ots.status === 2 &&
    ots.summary_infos &&
    ots.summary_infos.length > 0
  ) {
    // 将所有 content 拼接为完整 Markdown
    const fullMarkdown = ots.summary_infos
      .map((info) => info.content)
      .join('\n\n');

    // 将时间戳从秒转换为毫秒，并按 display 归一化 replaces
    const summaryInfos = ots.summary_infos.map((info) => {
      const replaces = normalizeSummaryReplaces(info.replaces);
      return {
        summary_id: info.summary_id,
        content: info.content,
        time_list: (info.time_list || []).map((t) => t * 1000),
        type: info.type,
        ...(replaces ? { replaces } : {}),
      };
    });

    result.official_template_summary_data = {
      summary_template_id: ots.summary_template_id,
      summary_template_title: ots.summary_template_title,
      summary_infos: summaryInfos,
      full_markdown: fullMarkdown,
      status: ots.status,
      lang: ots.lang,
      split_version: ots.split_version,
      has_graphic_summary: ots.has_graphic_summary,
      spkn_meta: ots.spkn_meta,
    };

    console.log('[Extractor] ✅ 提取官方模板纪要成功:', {
      title: ots.summary_template_title,
      infosCount: ots.summary_infos.length,
      markdownLength: fullMarkdown.length,
    });
  } else {
    console.log('[Extractor] 官方模板纪要未就绪或为空:', {
      hasOts: !!ots,
      status: ots?.status,
      infosCount: ots?.summary_infos?.length || 0,
    });
  }

  // 从 replaces 的 loadingGraphic 收集内嵌图文总结
  const embeddedGraphics: GraphicTemplateSummaryData[] = [];
  const officialData = result.official_template_summary_data;
  if (officialData) {
    for (const info of officialData.summary_infos) {
      for (const replace of info.replaces || []) {
        if (replace.display !== 'loadingGraphic') continue;
        for (const multimedia of replace.multimedias) {
          const embedded = parseEmbeddedGraphic(officialData, multimedia);
          if (embedded) embeddedGraphics.push(embedded);
        }
      }
    }
  }
  if (!result.graphic_template_summary_data && embeddedGraphics.length > 0) {
    result.graphic_template_summary_data = embeddedGraphics[0];
  }

  // 待办兜底：结构化 data.todo 未产出条目时，从官方模板纪要正文解析「待办事项」章节
  // 优先级由 extractMeetingData 统一裁决（结构化存在时不使用兜底）
  if (!result.todo_items || result.todo_items.length === 0) {
    const fullMarkdown =
      result.official_template_summary_data?.full_markdown || '';
    if (fullMarkdown) {
      const markdownTodos = extractTodosFromMarkdown(fullMarkdown);
      if (markdownTodos.length > 0) {
        result.todo_items_from_markdown = markdownTodos;
        console.log('[Extractor] ✅ 从官方模板纪要正文兜底解析待办:', {
          todoCount: markdownTodos.length,
        });
      }
    }
    // 图文 todos 块兜底（顶层与内嵌图文）
    const graphicsToScan: GraphicTemplateSummaryData[] = [];
    if (result.graphic_template_summary_data) {
      graphicsToScan.push(result.graphic_template_summary_data);
    }
    graphicsToScan.push(...embeddedGraphics);
    const graphicTodos = extractTodosFromGraphicSummaries(graphicsToScan);
    if (graphicTodos.length > 0) {
      result.todo_items_from_graphic = graphicTodos;
      console.log('[Extractor] ✅ 从图文总结 todos 块兜底提取待办:', {
        todoCount: graphicTodos.length,
      });
    }
  }

  return result;
}

/**
 * 从 query-timeline API 响应中提取时间轴事件并转换为章节
 * 将叙事性事件转换为 Chapter[] 格式
 */
export function extractFromQueryTimeline(response: QueryTimelineResponse): {
  timeline_chapters?: Chapter[];
} {
  console.log('[Extractor] 🔍 extractFromQueryTimeline 输入检查:', {
    isResponse: isQueryTimelineResponse(response),
    hasData: !!response?.data,
    hasTimelineInfo: !!response?.data?.timeline_info,
  });

  if (!isQueryTimelineResponse(response) || !response.data) {
    console.warn('[Extractor] 无效的 query-timeline API 响应:', {
      code: (response as any)?.code,
      hasData: !!(response as any)?.data,
    });
    return {};
  }

  const timelineInfo = response.data.timeline_info;
  if (
    !timelineInfo ||
    timelineInfo.status !== 2 ||
    !timelineInfo.timeline_infos ||
    timelineInfo.timeline_infos.length === 0
  ) {
    console.log('[Extractor] 时间轴数据未就绪或为空:', {
      hasTimelineInfo: !!timelineInfo,
      status: timelineInfo?.status,
      infosCount: timelineInfo?.timeline_infos?.length || 0,
    });
    return {};
  }

  // 按 start_time 排序
  const sortedEvents = [...timelineInfo.timeline_infos].sort(
    (a, b) => a.start_time - b.start_time
  );

  // 转换为 Chapter 格式
  const chapters: Chapter[] = sortedEvents.map((event, index) => {
    const startTimeMs = event.start_time * 1000; // 秒转毫秒
    const nextEvent = sortedEvents[index + 1];
    const endTimeMs = nextEvent ? nextEvent.start_time * 1000 : 0; // 最后一个事件没有结束时间

    // 从 content 中提取标题（取前 30 个字符或首句）
    let title = event.content;
    const firstSentence = event.content.match(/^[^。！？\n]+/);
    if (firstSentence && firstSentence[0].length <= 30) {
      title = firstSentence[0];
    } else if (event.content.length > 30) {
      title = event.content.substring(0, 30) + '...';
    }

    return {
      id: event.id,
      title: title,
      start_time: startTimeMs,
      end_time: endTimeMs,
      summary: event.content,
    };
  });

  console.log('[Extractor] ✅ 时间轴转章节成功:', {
    eventsCount: sortedEvents.length,
    chaptersCount: chapters.length,
  });

  const result = { timeline_chapters: chapters };
  console.log('[Extractor] 🔍 extractFromQueryTimeline 返回:', {
    hasTimelineChapters: !!result.timeline_chapters,
    count: result.timeline_chapters?.length,
  });
  return result;
}
