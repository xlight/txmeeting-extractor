/**
 * 腾讯会议数据类型定义
 * 基于真实 API 响应结构
 */

// ==================== API 原始响应类型 ====================

/**
 * 发言人信息（来自 minutes/detail API）
 */
export interface Speaker {
  user_id: string;
  user_name: string;
  user_key?: string;
  avatar_url?: string;
  is_edit?: boolean;
}

/**
 * 转写词语（words）
 */
export interface TranscriptWord {
  wid: string;
  start_time: number; // 毫秒
  end_time: number; // 毫秒
  text: string;
  ori_text?: string; // 原始文本（翻译前）
}

/**
 * 转写句子（sentences）
 */
export interface TranscriptSentence {
  sid: string;
  start_time: number; // 毫秒
  end_time: number; // 毫秒
  words: TranscriptWord[];
}

/**
 * 转写段落（paragraphs）- 来自 minutes/detail API
 */
export interface TranscriptParagraph {
  pid: string;
  lang: string;
  start_time: number; // 毫秒
  end_time: number; // 毫秒
  sentences: TranscriptSentence[];
  speaker: Speaker;
}

/**
 * 会议成员（来自 common-record-info API）
 */
export interface MeetingMember {
  app_uid?: string;
  avatar_url?: string;
  user_name: string;
}

/**
 * 会议基本信息（来自 common-record-info API）
 */
export interface MeetingInfo {
  subject: string; // 会议主题（可能是 base64 编码）
  origin_subject?: string;
  meeting_code: string;
  meeting_id: string;
  start_time: string; // 时间戳字符串（毫秒）
  end_time: string; // 时间戳字符串（毫秒）
  meeting_type?: number;
  is_rooms?: boolean;
  is_oversea?: boolean;
  hybrid_meeting_type?: number;
  sub_meeting_id?: string;
}

/**
 * 录制信息（来自 common-record-info API）
 */
export interface RecordingInfo {
  id: string; // 录制 ID
  sharing_id: string;
  name: string; // 录制名称（如 "录制1"）
  start_time: string; // 时间戳字符串（毫秒）
  end_time: string; // 时间戳字符串（毫秒）
  duration: string; // 时长（毫秒字符串）
  size: string; // 文件大小（字节字符串）
  state: number; // 状态码
  view_count?: number;
  download_count?: number;
  cover_url?: string;
  minutes_status?: number; // 会议纪要状态
  minutes_exportable?: number; // 是否可导出纪要
  record_type?: string; // "cloud_record"
  [key: string]: unknown; // 其他可选字段
}

// ==================== 简化的展示类型 ====================

/**
 * 转写片段（简化后用于展示）
 */
export interface TranscriptSegment {
  pid: string; // 段落ID
  start_time: number; // 开始时间（毫秒）
  end_time: number; // 结束时间（毫秒）
  text: string; // 转写文本
  speaker?: string; // 发言人
  speaker_id?: string; // 发言人ID
  avatar_url?: string; // 发言人头像
}

/**
 * 参会人员（简化后）
 */
export interface Participant {
  user_id?: string;
  user_name: string;
  avatar_url?: string;
  join_time?: number;
  leave_time?: number;
}

// 聊天消息
export interface ChatMessage {
  message_id: string;
  sender_id: string;
  sender_name: string;
  content: string;
  timestamp: number;
}

// 行动项
export interface ActionItem {
  id: string;
  description: string;
  assignee?: string;
  due_date?: string;
  status?: 'pending' | 'completed';
}

// 重点时刻
export interface Highlight {
  id: string;
  timestamp: number;
  description: string;
  content?: string;
}

// 会议元数据
export interface MeetingMetadata {
  meeting_id: string;
  recording_id: string;
  title: string;
  start_time?: number;
  end_time?: number;
  duration?: number; // 毫秒
  share_id?: string;
  short_url_code?: string;
  meeting_code?: string; // 会议号
  pk_meeting_info_id?: string; // 主键会议信息 ID
}

// ==================== 新增 API 数据类型 ====================

/**
 * 完整纪要（来自 get-full-summary API）
 */
export interface FullSummary {
  full_summary: string; // 完整纪要文本
  summary_deal_status: number; // 纪要处理状态
  lang: string; // 语言
  origin_full_summary?: string; // 原始纪要
  is_audio_detect_complete?: boolean; // 音频检测是否完成
  model_status?: number; // 模型状态
}

/**
 * 章节信息（增强版，来自 get-chapter API）
 */
export interface ChapterDetail {
  chapter_id: string; // 章节 ID
  title: string; // 章节标题
  start_time: number; // 开始时间（毫秒）
  end_time?: number; // 结束时间（毫秒，2026-12 实测 get-chapter 不返回该字段）
  summary?: string; // 章节纪要（get-chapter 不返回，minutes.chapters 可能包含）
  chapter_type?: number; // 章节类型
  origin_title?: string; // 原始标题
  orig_title?: string; // 原始标题（get-chapter 字段名）
  cover_url?: string; // 章节封面图（get-chapter 返回）
  lang?: string; // 语言
}

/**
 * 时间轴事件（来自 get-time-line API）
 */
export interface TimelineEvent {
  event_id: string; // 事件 ID
  event_time: number; // 事件时间（毫秒）
  event_type: number; // 事件类型
  event_title: string; // 事件标题
  event_content?: string; // 事件内容
  participants?: string[]; // 相关参与者
}

/**
 * 参会人员发言时长（来自 get-time-line API）
 */
export interface ParticipantTimeline {
  user_id: string; // 用户 ID
  user_name: string; // 用户姓名
  avatar_url?: string; // 头像 URL
  total_time: string; // 发言总时长（毫秒字符串）
  record_id?: string; // 录制 ID（2026-12 实测返回，分页合并键之一）
  start_time?: string; // 首次发言时间（毫秒字符串）
  user_key?: string; // 用户密钥（官方用于编辑态校验）
  is_edit?: boolean; // 名称是否被编辑
  scope?: Array<{
    // 发言时间段列表
    sid: string;
    start_time: string;
    end_time: string;
  }>;
}

/**
 * 纪要数据基础结构
 * 主题纪要、DeepSeek纪要、模板纪要、纪要偏好等共享的字段
 */
export interface SummaryDataBase {
  begin_summary: string; // 开场总结
  sub_points: Array<{
    // 要点列表
    sub_point_title: string; // 要点标题
    sub_point_vec_items: Array<{
      point: string; // 具体内容
      refs: any[]; // 引用（通常为空）
    }>;
  }>;
  end_summary: string; // 结束总结
  custom_summary: string; // 自定义纪要（HTML格式）
  orig_custom_summary: string; // 原始自定义纪要（HTML格式）
  summary_status: number; // 状态: 0=生成中, 1=失败, 2=成功
  lang: string; // 语言
  model_status: number; // 模型状态
}

/**
 * 主题纪要数据 (summary_type=8)
 * 来自 get-mul-summary-and-todo API
 */
export interface TopicSummaryData extends SummaryDataBase {}

/**
 * 分章节纪要数据 (summary_type=1)
 * 来自 get-mul-summary-and-todo API
 */
export interface ChapterSummaryData {
  summary_list: Array<{
    // 章节纪要列表
    summary_id: string; // 章节 ID
    title: string; // 章节标题
    summary: string; // 章节纪要
  }>;
  custom_summary: string; // 自定义纪要（HTML格式）
  orig_custom_summary: string; // 原始自定义纪要（HTML格式）
  summary_status: number; // 状态
  lang: string;
  model_status: number;
}

/**
 * 发言人观点数据 (summary_type=4)
 * 来自 get-mul-summary-and-todo API
 */
export interface SpeakerSummaryData {
  speakers_opinions: Array<{
    // 发言人观点列表
    speaker_id: string; // 发言人 ID/名称
    sub_points: Array<{
      // 观点列表
      sub_point_title: string; // 观点主题
      sub_point_vec_items: Array<{
        point: string; // 具体观点
        refs: any[]; // 引用(通常为空)
      }>;
    }>;
  }>;
  custom_summary: string; // 自定义纪要(HTML格式)
  orig_custom_summary: string; // 原始自定义纪要(HTML格式)
  summary_status: number;
  lang: string;
  model_status: number;
}

/**
 * DeepSeek 纪要数据
 * 来自 get-mul-summary-and-todo API
 */
export type DeepSeekSummaryData = SummaryDataBase;

/**
 * 模板纪要数据
 * 来自 get-mul-summary-and-todo / query-summary-and-note API
 * 2026-12 实测：正文为 Markdown（summary 字段），不再包含 begin_summary/sub_points
 */
export interface TemplateSummaryData {
  summary: string; // Markdown 正文
  draft_summary?: string; // 草稿（Markdown）
  custom_summary: string; // 自定义纪要（HTML）
  orig_custom_summary: string; // 原始自定义纪要（HTML）
  summary_status: number; // 0=生成中, 1=失败, 2=成功
  lang: string;
  summary_template_id?: string;
  summary_template_title?: string;
}

/**
 * 元宝纪要数据
 * 来自 get-mul-summary-and-todo / query-summary-and-note API
 * 2026-12 实测：yuanbao_summary.topic_summary.summary 为 Markdown（model_version=2）
 */
export interface YuanbaoSummaryData {
  summary: string; // Markdown 正文
  model_version?: number; // 模型版本（2 表示新版 Markdown 输出）
  custom_summary: string; // 自定义纪要（HTML）
  orig_custom_summary: string; // 原始自定义纪要（HTML）
  summary_status: number;
  lang: string;
  summary_template_id?: string;
  summary_template_title?: string;
}

/**
 * 纪要偏好（元信息）
 * 2026-12 实测 summary_preferences = { hunyuan: 2 }，仅表示用户默认纪要类型偏好，
 * 不是纪要内容，不渲染为卡片
 */
export interface SummaryPreferences {
  hunyuan?: number; // 默认展示的纪要类型（对应 summary_type 枚举）
}

/**
 * 待办事项数据
 * 来自 get-mul-summary-and-todo API (summary_type=4)
 */
export interface TodoItemData {
  todo_id: string; // 待办 ID
  todo_name: string; // 待办名称
  todo_time: string; // 提及时间
  background: string; // 背景说明
  persons: string[]; // 相关人员
  engine_type: number; // 引擎类型
  sort_by: number; // 排序
  done?: boolean; // 是否完成（来自图文总结 todos 块）
}

/**
 * 待办事项（来自 get-mul-summary-and-todo API）
 * @deprecated 使用 TodoItemData 代替
 */
export interface TodoItem {
  todo_id: string; // 待办 ID
  content: string; // 待办内容
  assignee?: string; // 负责人
  assignee_id?: string; // 负责人 ID
  due_date?: string; // 截止日期
  status?: number; // 状态：0=未完成，1=已完成
  priority?: number; // 优先级
  create_time?: number; // 创建时间
}

/**
 * 智能话题（来自 get-smart-topic API）
 */
export interface SmartTopic {
  topic_id: string; // 话题 ID
  topic_name: string; // 话题名称
  start_time: string; // 开始时间（毫秒字符串）
  end_time: string; // 结束时间（毫秒字符串）
  percentage: number; // 话题占会议总时长的比例（2026-12 实测为 0~1 小数，如 0.32 表示 32%）
  scope: Array<{
    // 话题包含的时间段片段
    pid: string; // 段落 ID
    start_time: string; // 开始时间（毫秒字符串）
    end_time: string; // 结束时间（毫秒字符串）
  }>;
  orig_name?: string; // 原始名称
}

/**
 * 录制文件（来自 get-multi-record-file API）
 */
export interface RecordingFile {
  file_id: string; // 文件 ID
  file_type: string; // 文件类型：video/audio/transcript
  file_name: string; // 文件名
  file_size?: number; // 文件大小（字节）
  download_url?: string; // 下载链接
  duration?: number; // 时长（毫秒）
  format?: string; // 格式：mp4/m4a/txt
  quality?: string; // 质量：hd/sd
}

// ==================== 录制元数据展示类型 ====================

/**
 * 共享待办数据（get-mul-summary-and-todo 与 query-summary-and-note 共用结构）
 */
export interface TodoData {
  todo_list?: Array<{
    todo_id?: string;
    todo_name?: string;
    todo_time?: string;
    background?: string;
    persons?: string[];
    engine_type?: number;
    sort_by?: number;
  }>;
  todo_status?: number; // 0=生成中, 1=失败, 2=成功
  // 2026-12 新增字段
  draft_todo?: unknown[]; // 草稿待办（仅 engine_type=0 的会展示）
  custom_todo?: unknown[]; // 用户自定义待办
  orig_custom_todo?: unknown[]; // 原始自定义待办
  lang?: string;
  model_status?: number;
}

/**
 * 创建者信息（来自 common-record-info 的 record_creator）
 */
export interface MeetingCreator {
  uid?: string; // 创建者 UID
  name?: string; // 创建者名称（昵称/姓名优先，兜底 AppID/UID）
  app_id?: string; // 创建者 AppID
}

/**
 * 新版 query API 的 AI 纪要包装结构
 * 正文位于 topic_summary，元信息（状态/模板）在包装层
 */
export interface SummaryWrapperData extends Omit<Partial<SummaryDataBase>, 'model_status'> {
  topic_summary?: Partial<SummaryDataBase>;
  topic_summary_switch?: boolean;
  summary?: string; // Markdown 正文（模板纪要直接结构）
  draft_summary?: string;
  model_version?: number;
  model_status?: number | string;
  data_type?: number;
  summary_template_id?: string;
  summary_template_title?: string;
  remaining_time?: string;
  default_summay_status?: number;
}

/**
 * 分享与下载权限信息（来自 common-record-info）
 */
export interface ShareInfo {
  allow_download?: boolean; // 是否允许下载
  sharing_state?: number | string; // 分享状态
  has_password?: boolean; // 是否需要分享密码
  total_view_count?: number; // 总观看次数
  total_download_count?: number; // 总下载次数
}

// ==================== UI 展示类型 ====================

/**
 * 智能话题（用于 UI 展示）
 */
export interface TopicInfo {
  id: string; // 话题 ID
  name: string; // 话题名称
  duration: number; // 时长（毫秒）
  percentage: number; // 占比（0-100）
  startTime: number; // 开始时间（毫秒）
  endTime: number; // 结束时间（毫秒）
}

/**
 * 参会人员发言统计（用于 UI 展示）
 */
export interface ParticipantSpeakingTime {
  id: string; // 用户 ID
  name: string; // 用户姓名
  avatarUrl?: string; // 头像 URL
  totalTime: number; // 发言总时长（毫秒）
  percentage: number; // 占比（0-100）
}

/**
 * 会议章节信息（用于 UI 展示，增强版）
 */
export interface ChapterInfo {
  id: string; // 章节 ID
  title: string; // 章节标题
  duration: number; // 时长（毫秒，计算得出）
  percentage: number; // 占比（0-100，计算得出）
  startTime: number; // 开始时间（毫秒）
  endTime: number; // 结束时间（毫秒，计算得出）
  coverUrl?: string; // 封面图 URL
  origTitle?: string; // 原始标题（未翻译）
  summary?: string; // 章节摘要
}

// ==================== 图文总结类型（query-summary-and-note） ====================

/**
 * 图文总结中的栏目（columns 类型组件的子项）
 */
export interface GraphicColumn {
  sub_title: string; // 子标题
  items: string[]; // 条目列表
  icon?: string; // 图标标识（官方用于视觉样式）
  color?: string; // 颜色标识（官方用于视觉样式）
}

/**
 * 图文总结组件（按 position_id 排序）
 * - highlight / single_column：content 为字符串数组
 * - columns：columns 为栏目列表
 */
export interface GraphicComponent {
  type: 'highlight' | 'columns' | 'single_column' | string; // 组件类型
  position_id: number; // 排序位置
  title: string; // 组件标题
  color?: string;
  content?: string[]; // highlight / single_column 的条目
  columns?: GraphicColumn[]; // columns 类型的栏目
  columns_count?: number;
  items?: Array<{ task: string; owners: string[]; done?: boolean; deadline?: string }>; // todos 类型的待办（2026-12 实测）
  paragraph?: string; // highlight 段落
  bullets?: string[]; // highlight 列表
  nodes?: Array<{ time?: string; sub_title?: string; description?: string }>; // timeline / outline / steps
  cards?: Array<{ value?: string | number; unit?: string; description?: string; tone?: string }>; // metric_cards
  tableColumns?: string[]; // table 列名（避免与 columns 块的 columns 字段同名冲突）
  rows?: Array<Record<string, string>>; // table 行数据
}

/**
 * 智能总结替换块中的多媒体条目（replaces[].multimedias[]）
 * - loadingImage：保留 id / url / desc / width / height
 * - loadingGraphic：保留 id / content(JSON 字符串) / desc
 */
export interface SummaryMultimedia {
  id?: string;
  url?: string;
  desc?: string;
  content?: string;
  width?: number;
  height?: number;
}

/**
 * 智能总结中的结构化替换块（official_template_summary.summary_infos[].replaces[]）
 */
export interface SummaryReplacement {
  id: string;
  display: string; // loadingImage | loadingGraphic | 其他（忽略）
  multimedias: SummaryMultimedia[];
}

/**
 * 图片块中的单张图片
 */
export interface SummaryImage {
  id?: string;
  url: string;
  desc?: string;
  width?: number;
  height?: number;
}

/**
 * 运行时派生的智能总结保序块（不持久化，由 buildSummaryBlocks 生成）
 */
export type SummaryInfoBlock =
  | { kind: 'markdown'; key: string; content: string }
  | { kind: 'images'; key: string; images: SummaryImage[] }
  | { kind: 'graphic'; key: string; desc?: string; graphic: GraphicTemplateSummaryData };

/**
 * 图文总结数据（来自 graphic_template_summary.summary_infos[0].content，JSON 字符串）
 */
export interface GraphicTemplateSummaryData {
  summary_template_id: string;
  summary_template_title: string; // 如 "图文总结"
  theme: string; // 主题
  description: string; // 描述
  speaker: string; // 发言人（文本）
  components: GraphicComponent[]; // 组件列表（按 position_id 排序）
  raw_text?: string; // content 无法解析为 JSON 时的原始文本兜底
  spkn_meta?: Record<string, string>; // 发言人 ID → 名称映射
  skeleton_text?: Record<string, string>; // 官方 UI 的占位文案
  status: number;
  lang: string;
}

/**
 * 会议统计数据（汇总三类数据）
 */
export interface MeetingStatistics {
  topics: TopicInfo[]; // 智能话题列表
  participants: ParticipantSpeakingTime[]; // 参会人员发言统计
  chapters: ChapterInfo[]; // 会议章节列表
}

// 完整会议数据（扩展版）
export interface MeetingData {
  metadata: MeetingMetadata;

  // 原有字段
  summary?: string; // AI智能总结（简要）
  minutes?: string; // 会议纪要
  transcript: TranscriptSegment[];
  participants?: Participant[];
  chat_messages?: ChatMessage[];
  action_items?: ActionItem[];
  highlights?: Highlight[];
  keywords?: string[]; // 关键词
  chapters?: Chapter[]; // 章节（简化版）
  chapters_source?: 'chapter_details' | 'minutes' | 'timeline'; // 章节来源（timeline 为无真实章节时的时间轴兜底）
  recording_info?: RecordingInfo; // 录制详细信息

  // 新增字段（来自新 API）
  full_summary?: FullSummary; // 完整纪要（详细、超详细版本）
  chapter_details?: ChapterDetail[]; // 章节详情（增强版）
  timeline?: TimelineEvent[]; // 时间轴事件
  todo_list?: TodoItem[]; // 待办事项列表
  smart_topics?: SmartTopic[]; // 智能话题
  recording_files?: RecordingFile[]; // 录制文件列表

  // 新增字段（来自 get-mul-summary-and-todo API）
  topic_summary_data?: TopicSummaryData; // 主题纪要
  chapter_summary_data?: ChapterSummaryData; // 分章节纪要
  speaker_summary_data?: SpeakerSummaryData; // 发言人观点
  todo_items?: TodoItemData[]; // 待办事项（新格式）

  // 新增字段（其他AI模型纪要）
  deepseek_summary_data?: DeepSeekSummaryData; // DeepSeek 纪要
  template_summary_data?: TemplateSummaryData; // 模板纪要
  summary_preferences?: SummaryPreferences; // 纪要偏好（仅元信息：默认纪要类型）
  dsv3_summary_data?: TopicSummaryData; // DSV3 纪要（复用结构）
  qw_summary_data?: TopicSummaryData; // QW 纪要（复用结构）
  yuanbao_summary_data?: YuanbaoSummaryData; // 元宝纪要（Markdown 载荷）

  // 新增字段（UI 展示用统计数据）
  statistics?: MeetingStatistics; // 会议统计数据（智能话题、参会人员发言、章节）

  // 新增字段（录制元数据展示，来自 common-record-info）
  creator?: MeetingCreator; // 创建者信息
  share_info?: ShareInfo; // 分享与下载权限

  // 新增字段（来自 query-summary-and-note 和 query-timeline 新版 API）
  official_template_summary_data?: OfficialTemplateSummaryData; // 官方模板纪要（Markdown 格式）
  graphic_template_summary_data?: GraphicTemplateSummaryData; // 图文总结（结构化）
  timeline_chapters?: Chapter[]; // 时间轴转换的章节列表
  summary_version?: number; // 纪要版本号

  captured_at: number; // 数据捕获时间戳
}

/**
 * 章节信息
 */
export interface Chapter {
  id: string;
  title: string;
  start_time: number; // 毫秒
  end_time: number; // 毫秒
  summary?: string;
}

// 缓存的会议数据（包含时间戳）
export interface CachedMeetingData {
  data: MeetingData;
  timestamp: number;
}

// ==================== API 响应类型 ====================

/**
 * minutes/detail API 响应
 */
export interface MinutesDetailResponse {
  code: number;
  minutes?: {
    lang: string;
    paragraphs: TranscriptParagraph[];
    keywords?: string[]; // 关键词数组：["智能体平台", "特殊教育大模型", ...]
    ori_keywords?: string[]; // 原始关键词数组
    chapters?: Array<{
      chapter_id: string;
      title: string;
      start_time: number;
      end_time: number;
      summary?: string;
    }>;
    summary?: string; // AI 纪要
    action_items?: Array<{
      id: string;
      content: string;
      assignee?: string;
    }>;
    audio_detect?: number;
    show_promotion?: boolean;
    recording_transcription?: boolean;
    trial_duration?: number;
    minutes_version?: number;
    is_cve?: boolean;
  };
  more?: boolean;
  nonce?: string;
}

/**
 * common-record-info API 响应
 */
export interface CommonRecordInfoResponse {
  code: number;
  err_detail?: string;
  msg?: string;
  data?: {
    sharing_id?: string;
    pk_meeting_info_id: string;
    total_recording_duration?: string;
    total_recording_size?: string;
    total_view_counts?: string;
    total_download_counts?: string;
    meeting_members?: MeetingMember[];
    meeting_info?: MeetingInfo;
    recordings?: RecordingInfo[];
    record_creator?: {
      creator_uid?: string;
      creator_name?: string;
      creator_appId?: string;
      creator_nick_name?: string;
      creator_corp_name?: string;
      creator_name_v2?: string;
    };
    allow_download?: boolean; // 是否允许下载
    sharing_state?: string | number; // 分享状态
    pwd?: string; // 访问密码（分享密码）
    sharing_pwd?: string; // 分享密码
    share_id?: string;
    [key: string]: unknown;
  };
}

// ==================== 新增 API 响应类型 ====================

/**
 * get-full-summary API 响应
 */
export interface GetFullSummaryResponse {
  code: number;
  err_detail?: string;
  msg?: string;
  data?: FullSummary;
  nonce?: string;
  timestamp?: number;
}

/**
 * get-chapter API 响应
 */
export interface GetChapterResponse {
  code: number;
  err_detail?: string;
  msg?: string;
  data?: {
    // 2026-12 实测：start_time 为毫秒字符串，不含 end_time/summary/chapter_type，含 cover_url/orig_title
    chapter_list?: Array<{
      chapter_id: string;
      title: string;
      start_time: string | number; // 毫秒字符串
      end_time?: string | number;
      summary?: string;
      chapter_type?: number;
      origin_title?: string;
      orig_title?: string;
      cover_url?: string;
      lang?: string;
    }>;
    chapter_status?: number; // 章节生成状态
    lang?: string;
    model_status?: number;
    is_audio_detect_complete?: boolean;
    is_incompleteness_chapter?: boolean; // 章节是否不完整
    auth_un_id?: string;
  };
  nonce?: string;
  timestamp?: number;
}

/**
 * get-time-line API 响应
 */
export interface GetTimeLineResponse {
  code: number;
  err_detail?: string;
  msg?: string;
  data?: {
    timelines?: ParticipantTimeline[]; // 参会人员发言时长列表
    timeline_list?: TimelineEvent[]; // 时间轴事件列表（旧格式，保留兼容性）
    timeline_status?: number;
    is_audio_detect_complete?: boolean;
    page?: number; // 当前页码（2026-12 起分页）
    page_size?: number; // 每页条数（官方固定 50）
    total_count?: string | number; // 总条数
  };
  nonce?: string;
  timestamp?: number;
}

/**
 * get-mul-summary-and-todo API 响应
 */
export interface GetMulSummaryAndTodoResponse {
  code: number;
  err_detail?: string;
  msg?: string;
  data?: {
    is_audio_detect_complete?: boolean;
    // 分章节纪要 (summary_type=1)
    chapter_summary?: {
      summary_list?: Array<{
        summary_id: string;
        title?: string;
        summary: string;
      }>;
      custom_summary?: string;
      orig_custom_summary?: string;
      summary_status?: number;
      lang?: string;
      model_status?: number;
    };
    // 主题纪要 (summary_type=8)
    topic_summary?: Partial<SummaryDataBase>;
    // 发言人观点 (summary_type=4)
    speaker_summary?: {
      speakers_opinions?: Array<{
        speaker_id: string;
        sub_points: Array<{
          sub_point_title: string;
          sub_point_vec_items: Array<{
            point: string;
            refs: any[];
          }>;
        }>;
      }>;
      custom_summary?: string;
      orig_custom_summary?: string;
      summary_status?: number;
      lang?: string;
      model_status?: number;
    };
    // DeepSeek 纪要
    deepseek_summary?: SummaryWrapperData | Partial<SummaryDataBase> | null;
    // DeepSeek R1 纪要（新字段）
    ds_r1_summary?: SummaryWrapperData | Partial<SummaryDataBase> | null;
    // 模板纪要（2026-12 实测：Markdown 载荷 summary/draft_summary，无 begin_summary）
    template_summary?: Partial<TemplateSummaryData> | null;
    // 混元纪要偏好（旧字段，保留兼容）
    hunyuan?: SummaryPreferences;
    // 纪要偏好（2026-12 实测：仅 { hunyuan: number }，表示默认纪要类型）
    summary_preferences?: SummaryPreferences;
    // DSV3 纪要
    dsv3_summary?: Partial<SummaryDataBase> | null;
    dsv3_chapter_summary?: unknown | null; // DSV3 分章节纪要（结构待观察）
    dsv3_speak_summary?: unknown | null; // DSV3 发言人纪要（结构待观察）
    // QW 纪要
    qw_summary?: Partial<SummaryDataBase> | null;
    qw_todo?: TodoData | null; // QW 待办（Markdown 文本 todo）
    // 元宝纪要（2026-12 实测：topic_summary.summary 为 Markdown，model_version=2）
    yuanbao_summary?: {
      topic_summary?: Partial<TemplateSummaryData> & Partial<SummaryDataBase>;
      topic_summary_switch?: boolean;
      [key: string]: unknown;
    } | null;
    default_show_summary_type?: number; // 默认展示的纪要类型（summary_type 枚举）
    hit_qw_gray?: boolean;
    auth_un_id?: string;
    // 待办事项 (仅在 summary_type=4 时返回；结构见 TodoData)
    todo?: TodoData | null;
    // 旧格式待办列表（保留兼容性）
    todo_list?: Array<{
      todo_id?: string;
      content: string;
      assignee?: string;
      assignee_id?: string;
      due_date?: string;
      status?: number;
      priority?: number;
      create_time?: number;
    }>;
    todo_status?: number;
  };
  nonce?: string;
  timestamp?: number;
}

/**
 * get-smart-topic API 响应
 */
export interface GetSmartTopicResponse {
  code: number;
  err_detail?: string;
  msg?: string;
  data?: {
    record_id?: string;
    meeting_id?: string;
    topic_status?: number; // 话题生成状态：0=生成中，1=失败，2=成功
    topic_infos?: Array<{
      topic_id: string;
      topic_name: string;
      start_time: string; // 毫秒字符串
      end_time: string; // 毫秒字符串
      percentage: number; // 占比（0~1 小数）
      scope: Array<{
        pid: string;
        start_time: string;
        end_time: string;
      }>;
      orig_name?: string;
    }>;
    is_audio_detect_complete?: boolean;
    lang?: string;
    model_status?: number; // 2=无法生成话题（官方判定）
  };
  nonce?: string;
  timestamp?: number;
}

/**
 * get-multi-record-file API 响应
 */
export interface GetMultiRecordFileResponse {
  code: number;
  err_detail?: string;
  msg?: string;
  data?: {
    file_list?: Array<{
      file_id: string;
      file_type: string;
      file_name: string;
      file_size?: number;
      download_url?: string;
      duration?: number;
      format?: string;
      quality?: string;
    }>;
  };
  nonce?: string;
  timestamp?: number;
}

// ==================== 新版页面 API 响应类型 ====================

/**
 * query-summary-and-note API 响应
 * 腾讯会议新版页面使用的纪要 API，返回 LLM 生成的 Markdown 格式内容
 */
export interface QuerySummaryAndNoteResponse {
  code: number;
  err_detail?: string;
  msg?: string;
  data?: {
    summary_version?: number; // 纪要版本号
    is_audio_detect_complete?: boolean;
    deepseek_summary?: SummaryWrapperData | null; // 包装结构（正文在 topic_summary）
    todo?: TodoData | null; // 与旧版结构相同
    template_summary?: (SummaryWrapperData & Partial<TemplateSummaryData>) | null; // 2026-12 实测为 Markdown 载荷
    official_template_summary?: {
      summary_template_id: string;
      summary_template_title: string; // 如 "智能总结"
      summary_infos: Array<{
        summary_id: string;
        content: string; // LLM 生成的 Markdown 文本
        ori_content: string;
        time_list: number[]; // 关联的时间戳（秒）
        type: number;
        replaces?: SummaryReplacement[];
      }>;
      status: number; // 0=生成中, 1=失败, 2=成功
      lang: string;
      split_version?: number;
      has_graphic_summary?: boolean; // 是否存在图文总结
      spkn_version?: number;
      spkn_meta?: Record<string, string>; // 发言人 ID → "uid-sp:名称" 映射
    };
    user_note_info?: unknown[];
    yuanbao_summary?: SummaryWrapperData | null; // 包装结构（正文在 topic_summary.summary，Markdown）
    voice_recorder_summary?: unknown | null; // 录音笔纪要（结构待观察）
    graphic_template_summary?: {
      // 图文总结（结构化 JSON 字符串）
      summary_template_id: string;
      summary_template_title: string; // 如 "图文总结"
      summary_infos: Array<{
        summary_id: string;
        content: string; // JSON 字符串：{ theme, description, speaker, components }
        ori_content: string;
        time_list: number[];
        type: number;
      }>;
      status: number;
      lang: string;
      split_version?: number;
      spkn_version?: number;
      spkn_meta?: Record<string, string>;
      skeleton_text?: Record<string, string>; // 官方 UI 占位文案（如 { speaker: "发言人", theme: "主题摘要" }）
    } | null;
    split_version?: number;
    gray_ui_version?: number;
    spkn_version?: number;
    spkn_meta?: Record<string, string>;
    queue_wait_min?: number;
    ai_pro_status?: number;
    voice_quota_state?: unknown | null;
  };
  nonce?: string;
  timestamp?: number;
}

/**
 * query-timeline API 响应
 * 腾讯会议新版页面使用的时间轴 API，返回叙事性事件
 */
export interface QueryTimelineResponse {
  code: number;
  err_detail?: string;
  msg?: string;
  data?: {
    timeline_info?: {
      timeline_infos: Array<{
        id: string;
        content: string; // 叙事性描述
        ori_content: string;
        start_time: number; // 秒
      }>;
      status: number; // 0=生成中, 1=失败, 2=成功
      lang: string;
      is_audio_detect_complete?: boolean;
    };
  };
  nonce?: string;
  timestamp?: number;
}

/**
 * 提取后的官方模板纪要数据
 * 从 query-summary-and-note API 响应中提取
 */
export interface OfficialTemplateSummaryData {
  summary_template_id: string;
  summary_template_title: string;
  summary_infos: Array<{
    summary_id: string;
    content: string; // 原始 Markdown 文本
    time_list: number[]; // 毫秒级时间戳
    type: number;
    replaces?: SummaryReplacement[];
  }>;
  full_markdown: string; // 所有 content 拼接的完整 Markdown
  status: number;
  lang: string;
  split_version?: number;
  has_graphic_summary?: boolean;
  spkn_meta?: Record<string, string>; // 发言人 ID → 名称映射（官方以 "uid-sp:名称" 格式编码）
}

/**
 * 通用 API 响应类型
 */
export interface TencentMeetingAPIResponse {
  code: number;
  message?: string;
  err_detail?: string;
  msg?: string;
  data?: unknown;
  minutes?: unknown;
}

// Chrome Storage 键名常量
export const STORAGE_KEYS = {
  MEETINGS: 'cached_meetings',
  CURRENT_MEETING_ID: 'current_meeting_id',
} as const;

// 消息类型（用于background和popup通信）
export enum MessageType {
  GET_MEETING_DATA = 'GET_MEETING_DATA',
  MEETING_DATA_UPDATED = 'MEETING_DATA_UPDATED',
  CLEAR_CACHE = 'CLEAR_CACHE',
}

export interface Message {
  type: MessageType;
  payload?: unknown;
}

export interface GetMeetingDataMessage extends Message {
  type: MessageType.GET_MEETING_DATA;
  payload?: {
    meetingId?: string;
    recordingId?: string;
  };
}

export interface MeetingDataResponse {
  success: boolean;
  data?: MeetingData;
  error?: string;
}

// ==================== 数据验证辅助函数 ====================

/**
 * 检查值是否为有效字符串
 * @param value - 待检查的值
 * @returns 是否为非空字符串
 */
export function isValidString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * 检查值是否为有效数字
 * @param value - 待检查的值
 * @returns 是否为有效的有限数字
 */
export function isValidNumber(value: unknown): value is number {
  return typeof value === 'number' && !isNaN(value) && isFinite(value);
}

/**
 * 检查值是否为有效数组
 * @param value - 待检查的值
 * @returns 是否为非空数组
 */
export function isValidArray<T>(value: unknown): value is T[] {
  return Array.isArray(value) && value.length > 0;
}

/**
 * 安全解析数字（从字符串或数字）
 * @param value - 字符串或数字类型的值
 * @returns 解析后的数字，失败时返回 undefined
 */
export function parseNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const num = parseFloat(value);
    return isNaN(num) ? undefined : num;
  }
  return undefined;
}

/**
 * 安全解析时间戳（毫秒）
 * @param value - 时间戳字符串或数字
 * @returns 解析后的时间戳（毫秒），验证范围在 2000-2100 年之间
 */
export function parseTimestamp(value: unknown): number | undefined {
  const num = parseNumber(value);
  // 验证时间戳是否在合理范围内（2000-2100年）
  if (num && num > 946684800000 && num < 4102444800000) {
    return num;
  }
  return undefined;
}

/**
 * 解码 Base64 编码的字符串（用于会议主题）
 * @param encoded - Base64 编码的字符串
 * @returns 解码后的字符串，失败时返回原始值
 */
export function decodeBase64(encoded: string): string {
  try {
    // 检查是否为 Base64 格式（只包含合法字符）
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
      return encoded;
    }
    return decodeURIComponent(escape(atob(encoded)));
  } catch {
    // 如果解码失败，返回原始值
    return encoded;
  }
}

/**
 * 类型守卫：检查是否为有效的 MinutesDetailResponse
 */
export function isMinutesDetailResponse(
  value: unknown
): value is MinutesDetailResponse {
  const response = value as MinutesDetailResponse;
  return (
    typeof response === 'object' &&
    response !== null &&
    typeof response.code === 'number' &&
    response.code === 0 &&
    response.minutes !== undefined
  );
}

/**
 * 类型守卫：检查是否为有效的 CommonRecordInfoResponse
 */
export function isCommonRecordInfoResponse(
  value: unknown
): value is CommonRecordInfoResponse {
  const response = value as CommonRecordInfoResponse;
  return (
    typeof response === 'object' &&
    response !== null &&
    typeof response.code === 'number' &&
    response.code === 0 &&
    response.data !== undefined
  );
}

// ==================== 新增 API 类型守卫 ====================

/**
 * 类型守卫：检查是否为有效的 GetFullSummaryResponse
 */
export function isGetFullSummaryResponse(
  value: unknown
): value is GetFullSummaryResponse {
  const response = value as GetFullSummaryResponse;
  return (
    typeof response === 'object' &&
    response !== null &&
    typeof response.code === 'number' &&
    response.code === 0 &&
    response.data !== undefined
  );
}

/**
 * 类型守卫：检查是否为有效的 GetChapterResponse
 */
export function isGetChapterResponse(
  value: unknown
): value is GetChapterResponse {
  const response = value as GetChapterResponse;
  return (
    typeof response === 'object' &&
    response !== null &&
    typeof response.code === 'number' &&
    response.code === 0 &&
    response.data !== undefined
  );
}

/**
 * 类型守卫：检查是否为有效的 GetTimeLineResponse
 */
export function isGetTimeLineResponse(
  value: unknown
): value is GetTimeLineResponse {
  const response = value as GetTimeLineResponse;
  return (
    typeof response === 'object' &&
    response !== null &&
    typeof response.code === 'number' &&
    response.code === 0 &&
    response.data !== undefined
  );
}

/**
 * 类型守卫：检查是否为有效的 GetMulSummaryAndTodoResponse
 */
export function isGetMulSummaryAndTodoResponse(
  value: unknown
): value is GetMulSummaryAndTodoResponse {
  const response = value as GetMulSummaryAndTodoResponse;
  return (
    typeof response === 'object' &&
    response !== null &&
    typeof response.code === 'number' &&
    response.code === 0 &&
    response.data !== undefined
  );
}

/**
 * 类型守卫：检查是否为有效的 GetSmartTopicResponse
 */
export function isGetSmartTopicResponse(
  value: unknown
): value is GetSmartTopicResponse {
  const response = value as GetSmartTopicResponse;
  return (
    typeof response === 'object' &&
    response !== null &&
    typeof response.code === 'number' &&
    response.code === 0 &&
    response.data !== undefined
  );
}

/**
 * 类型守卫：检查是否为有效的 GetMultiRecordFileResponse
 */
export function isGetMultiRecordFileResponse(
  value: unknown
): value is GetMultiRecordFileResponse {
  const response = value as GetMultiRecordFileResponse;
  return (
    typeof response === 'object' &&
    response !== null &&
    typeof response.code === 'number' &&
    response.code === 0 &&
    response.data !== undefined
  );
}

// ==================== 新版页面 API 类型守卫 ====================

/**
 * 类型守卫：检查是否为有效的 QuerySummaryAndNoteResponse
 */
export function isQuerySummaryAndNoteResponse(
  value: unknown
): value is QuerySummaryAndNoteResponse {
  const response = value as QuerySummaryAndNoteResponse;
  return (
    typeof response === 'object' &&
    response !== null &&
    typeof response.code === 'number' &&
    response.code === 0 &&
    response.data !== undefined
  );
}

/**
 * 类型守卫：检查是否为有效的 QueryTimelineResponse
 */
export function isQueryTimelineResponse(
  value: unknown
): value is QueryTimelineResponse {
  const response = value as QueryTimelineResponse;
  return (
    typeof response === 'object' &&
    response !== null &&
    typeof response.code === 'number' &&
    response.code === 0 &&
    response.data !== undefined
  );
}
