## 1. 类型（src/types/meeting.ts）

- [x] 1.1 定义共享待办结构类型（与 GetMulSummaryAndTodoResponse.data.todo 一致：todo_list + todo_status），并将 QuerySummaryAndNoteResponse.data.todo 从 unknown 收紧为可 null 的该结构
- [x] 1.2 将 QuerySummaryAndNoteResponse.data 的 deepseek_summary / template_summary / yuanbao_summary 从 unknown 收紧为可 null 的 Partial<SummaryDataBase>
- [x] 1.3 新增 MeetingCreator（uid/name/app_id）与 ShareInfo（allow_download/sharing_state/has_password/total_view_count/total_download_count）类型，并在 MeetingData 增加可选的 creator 与 share_info 字段

## 2. 提取逻辑（src/utils/extractor.ts）

- [x] 2.1 抽取共享助手 extractTodoItems(todo)：todo_status===2 且过滤缺少 todo_id/todo_name 的项，映射 todo_id/todo_name/todo_time/background/persons/engine_type/sort_by；重构 extractFromMulSummaryAndTodo 复用该助手（行为不变）
- [x] 2.2 扩展 extractFromQuerySummaryAndNote：解析 data.todo 并通过共享助手产出 todo_items
- [x] 2.3 扩展 extractFromQuerySummaryAndNote：解析 data.deepseek_summary / data.template_summary / data.yuanbao_summary，复用 extractAISummary 产出 deepseek_summary_data / template_summary_data / yuanbao_summary_data
- [x] 2.4 extractMeetingData 合并 todo_items 时对新旧两条链路结果 concat，避免覆盖丢失
- [x] 2.5 扩展 extractFromCommonRecordInfo：从 record_creator 提取 creator（name 优先 creator_name/creator_nick_name/creator_name_v2，兜底 appId/uid）；从 allow_download/sharing_state/pwd/sharing_pwd/total_view_counts/total_download_counts 提取 share_info（has_password 需密码判断、字符串数字转 number）

## 3. UI（src/popup/components/views/OverviewView.tsx + OverviewView.module.css）

- [x] 3.1 新增智能话题引导提示样式（module.css）
- [x] 3.2 OverviewView 渲染智能话题引导：smart_topics 与 statistics.topics 均为空时提示「请先在腾讯会议记录页打开『智能话题』标签」
- [x] 3.3 OverviewView 渲染待办空态引导：todo_items/todo_list 均空时提示「待办可能尚未生成，或需在腾讯会议页面查看」
- [x] 3.4 会议信息卡增强：新增「会议号」（metadata.meeting_code，有值才渲染）与「创建者」（creator.name 兜底 app_id，有值才渲染）两行
- [x] 3.5 新增「录制信息」卡样式（module.css）：封面缩略图、录制名称、时长、大小、观看次数、下载次数、权限标签
- [x] 3.6 OverviewView 渲染录制信息卡：封面（cover_url 加载失败 onError 隐藏）、名称（recording_info.name）、时长（recording_info.duration）、大小（size 格式化 MB）、观看（view_count 优先于 share_info.total_view_count）、下载（download_count 优先于 total_download_count）、「允许/不允许下载」「需密码/无需密码」标签；数据缺失项隐藏

## 4. 测试与验证

- [x] 4.1 新增 extractFromQuerySummaryAndNote 提取 todo 的测试：正常提取、todo_status!=2 返回空、缺必填字段被过滤
- [x] 4.2 新增 deepseek_summary / template_summary / yuanbao_summary 提取测试（含字段为 null 时不产生数据的用例）
- [x] 4.3 新增 extractMeetingData 新旧链路待办合并测试（双路均有 todo 时 concat 不覆盖）
- [x] 4.4 新增 extractFromCommonRecordInfo 元数据提取测试：creator 名称优先与兜底、share_info 的 has_password/allow_download/字符串数字转换、字段缺失容错
- [x] 4.5 运行 npm test（jest）全部通过、tsc --noEmit 无类型错误
- [x] 4.6 构建插件（vite build + scripts/post-build.mjs）并确认 dist 产出正常

## 5. 实测修正（公开样本回归）

- [x] 5.1 新增 unwrapSummary 助手：对 deepseek_summary / template_summary / yuanbao_summary 做包装结构解包（正文取 topic_summary，元信息 summary_status/lang/model_status/custom_summary/orig_custom_summary 取包装层），并兼容直接结构
- [x] 5.2 extractFromQuerySummaryAndNote 接入 unwrapSummary，保证解包后 begin_summary/sub_points 非空（以公开样本 KP4g34Y9f3 的真实 deepseek_summary 结构为准）
- [x] 5.3 OverviewView「主题纪要」状态改绑新版数据源：topic_summary_data.summary_status===2 或 deepseek_summary_data.summary_status===2；展示内容优先使用解包后的 deepseek 纪要
- [x] 5.4 章节数量口径修正：OverviewView 统计与 statistics.chapters 仅取 chapter_details 或 minutes.chapters（皆空则 0）；timeline_chapters 仅保留供章节视图/导出兜底，不再计入「章节数量」
- [x] 5.5 新增测试：包装结构解包（含 topic_summary 缺失时回退 custom/orig 文本）、直接结构兼容、章节数量不计入时间轴事件、主题纪要状态由 deepseek 判定
- [x] 5.6 用公开样本 KP4g34Y9f3 真实响应回归验证：todo_items 为 8、deepseek_summary_data.sub_points 大于 0 且 begin_summary 非空、章节数量在无会议章节数据时为 0
- [x] 5.7 重新运行 npm test（jest）与 tsc --noEmit，重建 dist 并确认产出正常

## 6. 待办来源②（正文 markdown 兜底）

- [x] 6.1 新增 extractTodosFromMarkdown(markdown) 助手：定位「待办事项」章节（兼容一到四级标题与中文序号），解析列表项为 TodoItemData[]（去除 @人名 与加粗标记得到 todo_name，@人名 提取为 persons，生成稳定合成 todo_id），并正确处理章节边界
- [x] 6.2 extractFromQuerySummaryAndNote：当结构化 data.todo 未产出条目时，用 official_template_summary 的正文 markdown 兜底；结构化存在时不得使用兜底，避免重复
- [x] 6.3 测试：以 AReaL 真实正文片段（「四、待办事项」+ @人名 + 加粗）验证解析、无待办章节返回空、结构化与 markdown 同时存在时仅取结构化
- [x] 6.4 extractMeetingData 合并顺序确认：旧链路结构化 > 新版结构化 > markdown 兜底，兜底仅在结构化全空时生效
- [x] 6.5 公开样本回归：KP4g34Y9f3 仍为 8 条（不被兜底重复）、NxOE3zRm59 兜底解析出 5 条以上待办
- [x] 6.6 运行 npm test（jest）、tsc --noEmit 并重建 dist

## 7. 兜底待办人名边界修正

- [x] 7.1 改进 extractTodosFromMarkdown 的 @人名 提取：按人名首字符类别判定边界（中日韩起始取连续中日韩字符；英文/数字起始取连续非中日韩词并可含空格），清理尾部标点；todo_name 清洗使用同一规则，不残留 @片段
- [x] 7.2 测试：@Rongzhi Gu 完整提取、@张三 负责跟进 仅取「张三」、多个 @人 正确切分、无 @ 的列表项不受影响
- [x] 7.3 回归 markdown 兜底样本（NxOE3zRm59 / 2BYLvJvdc5 / KPLm9GLYc8）：待办条数与页面一致，人名完整
- [x] 7.4 运行 npm test、tsc --noEmit 并重建 dist

## 8. AI 纪要状态卡条件化

- [x] 8.1 OverviewView：「AI 纪要状态」卡改为条件渲染——仅当 hasTopicSummary || hasChapterSummary || hasSpeakerSummary 时显示整卡（含主题纪要内容块），否则不渲染
- [x] 8.2 SummaryView：hasTopicSummary 改为 topic_summary_data.summary_status === 2 || deepseek_summary_data.summary_status === 2，与概览视图判定一致
- [x] 8.3 确认状态卡条件化后：新版页面（全待生成）整卡隐藏、旧页面（有数据）正常显示；主题纪要内容块随卡展示
- [x] 8.4 运行 npm test、tsc --noEmit，重建 dist

## 9. 统计视图接入时间轴

- [x] 9.1 ChaptersView 新增「时间轴」区块：使用 meetingData.timeline_chapters 渲染垂直时间线（起始时间、时长、事件标题与摘要），区块标注「时间轴 · 非章节」；navItems 同步
- [x] 9.2 空态逻辑：hasTimeline 计入 hasAnyData；无数据时空态文案改为新版页面说明（智能话题/发言/智能章节需页面生成，不误导等待）
- [x] 9.3 时间轴样式（ChaptersView.module.css：timelineList/timelineItem/marker/时间/标题/摘要）
- [x] 9.4 运行 npm test、tsc --noEmit、重建 dist，并用真实样本（KP4g34Y9f3 5 事件、NxOE3zRm59 10 事件）核对时间轴数据源

## 10. 概览统计卡移除「智能话题/待办事项」

- [x] 10.1 OverviewView 统计卡删除「智能话题」「待办事项」两个格子，保留转写字数 / 参与人数 / 章节数量 / 转写段落
- [x] 10.2 清理不再使用的 topicsCount / todoCount 变量；statsGrid 网格由 3 列改 2 列（2x2）
- [x] 10.3 确认待办仍正常提取并展示：数据层与 SummaryView 待办卡不受影响
- [x] 10.4 运行 npm test、tsc --noEmit，重建 dist