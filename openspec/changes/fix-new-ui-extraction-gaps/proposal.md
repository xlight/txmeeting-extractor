## Why

腾讯会议新版云录屏分享页（/cw/，2026 新 UI）已更换数据接口：实测页面不再调用旧 API get-mul-summary-and-todo，待办事项与多模型 AI 纪要改由 query-summary-and-note 返回（真实响应 data 中包含 todo、deepseek_summary、template_summary、yuanbao_summary 字段）；同时分享只读页不再发送 get-smart-topic 请求。插件仍只从旧 API 与官方模板纪要解析，导致新版页面的「待办事项」及 DeepSeek/模板/元宝纪要无法提取——实测用项目自身 extractor 解析真实响应，extractFromQuerySummaryAndNote 仅返回 summary_version 与 official_template_summary_data，todo 与多模型纪要全部丢失。

此外，页面提供的录制元数据（会议号、观看/下载次数、录制大小、封面、创建者、分享权限）已被插件缓存（RecordingInfo、metadata.meeting_code 等字段早已提取）却从未在 popup 中展示给用户。

## What Changes

- **新增**：从 query-summary-and-note 响应提取待办事项（data.todo，todo_status === 2 且必填字段过滤），合并进 MeetingData.todo_items。
- **新增**：从 query-summary-and-note 响应提取 DeepSeek 纪要/模板纪要/元宝纪要（data.deepseek_summary / data.template_summary / data.yuanbao_summary），合并到对应 *_summary_data。
- **类型收紧**：QuerySummaryAndNoteResponse.data 中 todo、deepseek_summary、template_summary、yuanbao_summary 从 unknown 收紧为与 GetMulSummaryAndTodoResponse 一致的具名结构。
- **新增**：从 common-record-info 响应提取创建者（record_creator）与分享信息（allow_download、sharing_state、是否需要密码、总观看/下载数），并新增 MeetingData.creator / share_info 字段。
- **新增**：popup 展示录制元数据——会议信息卡补充会议号、创建者、分享权限；新增「录制信息」卡展示封面、录制名称、录制时长、大小、观看次数、下载次数。
- **智能话题/待办引导**：分享只读页无入口、页面不发请求时，popup 在无话题/待办数据时给出操作引导提示（不影响提数逻辑，不改动后台拦截）。
- **实测修正 1（DeepSeek 纪要解包）**：query-summary-and-note 的 deepseek_summary 是包装结构，正文位于 deepseek_summary.topic_summary（begin_summary/sub_points/end_summary），包装层提供 summary_status 与 custom 文本。提取时必须解包 topic_summary，否则产出状态正确但内容为空的结构（公开样本 PFCC Meeting 已复现：解包前 begin_summary 为空、sub_points 为 0，解包后应为长文本 + 4 个要点）。
- **实测修正 2（AI 纪要状态数据源）**：新版页面不调用 get-mul-summary-and-todo，而「主题纪要」状态原先只依据旧链路的 topic_summary_data，导致新版页面下永远显示「待生成」（即使页面已有主题摘要）。主题纪要状态改为依据 deepseek_summary.summary_status 判定。
- **实测修正 3（章节数量口径）**：新版分享页不调用 get-chapter，插件 chapter_details 永远为空，chapters 回退到 query-timeline 转换结果，导致「章节数量」实际等于时间轴事件数（公开样本显示 5，而上一个空会议显示 9 但官方为 0）。章节数量改为仅统计会议章节数据（chapter_details 或 minutes.chapters），不可用时显示 0。
- **实测修正 4（待办来源②：官方模板纪要 markdown）**：新版页面下待办存在两个来源——结构化 data.todo（如样本 KP4g34Y9f3）与官方模板纪要「智能总结」正文中的「待办事项」章节（如样本 NxOE3zRm59：data.todo 为 null，但正文含 5 条以上带 @人的待办）。当前插件只解析结构化来源，导致后一种会议「待办事项」显示 0。新增：结构化待办为空时，从 official_template_summary 的 markdown 解析「待办事项」章节作为兜底（提取列表项文本与 @人名），结构化来源优先且不重复。
- **实测修正 5（兜底待办的人名提取）**：markdown 兜底解析中，@人名 的提取会在空格处截断，导致含空格的英文/复合人名不完整（真实样本 crm/2BYLvJvdc5 页面为「@Rongzhi Gu」，插件提取为「Rongzhi」）。修正为：按人名首字符类型判定边界——中文名取开头连续中日韩字符，英文/数字名取连续非中日韩字符（允许内部空格），并清理尾部标点。
- **实测修正 6（AI 纪要状态卡条件化）**：新版页面下「分章节纪要」「发言人观点」对应字段（graphic_template_summary / voice_recorder_summary）在全部实测样本中均为 null，恒定为「待生成」造成误导，而旧版页面（/ct/、旧 /cw/）仍能获取。概览视图的「AI 纪要状态」卡改为条件渲染：仅当主题/分章节/发言人任一纪要已生成（summary_status=2）时显示，否则整卡隐藏；同时修正 SummaryView 的主题纪要判定，与概览视图一致接入 DeepSeek 解包结果。
- **增强（实测修正 7：统计视图接入时间轴）**：新版页面下「会议统计」视图的三类数据（智能话题 / 参会人员发言 / 智能章节）均依赖已废弃的旧 API，实测全部不可得，导致该视图只有标题。query-timeline 的时间轴事件（timeline_chapters）在新版页面稳定可得，作为独立区块「时间轴」接入统计视图（标注非章节），并优化无数据时的空态文案。
- **实测修正 8（概览统计卡移除两项）**：概览「统计数据」卡中的「智能话题」（新版分享页几乎恒为 0）与「待办事项」（部分会议才有值）常以 0 占位，改为固定移除两项，统计卡只保留 4 项：转写字数 / 参与人数 / 章节数量 / 转写段落。待办事项仍在纪要视图（SummaryView 待办卡）与会议数据中展示，不影响提取。
- 补充单元测试覆盖新版 API 的待办（含 markdown 兜底与人名边界）、多模型纪要（含包装结构解包）、录制元数据提取，并以公开样本做回归验证。

## Capabilities

### New Capabilities
- meeting-data/todo-extraction: 从新版 query-summary-and-note API 提取待办事项并合并进会议数据
- meeting-data/ai-note-extraction: 从新版 query-summary-and-note API 提取 DeepSeek/模板/元宝多模型纪要
- meeting-data/record-meta-display: 提取并展示页面提供的会议/录制元数据（会议号、创建者、观看/下载次数、录制大小、封面、分享权限）
- meeting-data/statistics-display: 概览统计的展示口径（章节数量不得计入时间轴事件；各统计项与数据语义一一对应）

### Modified Capabilities
<!-- 无既有能力 spec，暂无修改 -->

## Impact

- src/utils/extractor.ts: extractFromQuerySummaryAndNote 扩展（todo/多模型纪要）、extractFromCommonRecordInfo 扩展（creator/share_info 提取）、共享 extractTodoItems 助手
- src/types/meeting.ts: QuerySummaryAndNoteResponse 类型收紧；新增 MeetingCreator / ShareInfo 类型与 MeetingData.creator / share_info 字段
- src/popup/components/views/OverviewView.tsx（及 OverviewView.module.css）: 会议信息卡增强 + 新增录制信息卡 + 智能话题/待办引导提示
- src/__tests__/extractor.test.ts: 新增待办、多模型纪要（含包装结构解包）、录制元数据提取测试用例
- 无外部依赖、无 manifest 变更
- 回归样本（公开分享页，实测验证用）：
  - https://meeting.tencent.com/cw/KP4g34Y9f3 （PaddlePaddle PFCC Meeting：8 条结构化待办、134 段转写、deepseek_summary 包装结构、query-timeline 5 个事件）
  - https://meeting.tencent.com/cw/NxOE3zRm59 （AReaL Community Meetup：data.todo 为 null 但「智能总结」正文含 5 条以上待办；4 页 minutes/detail 共 408 段转写；query-timeline 10 个事件；official_template_summary 40 段）
  - https://meeting.tencent.com/cw/l5kaPEWp9b （空模板会议：官方章节 0 而 query-timeline 9 个事件，用于验证章节口径修正）
- 路径说明（实测）：meeting.tencent.com/dm/xxx 会重定向到「加入会议」页，属于入会链接而非录制分享页，插件无需支持；分享页实际为 cw/ct/crm（crm 会重定向到 cw）。
