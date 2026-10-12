## Context

动机见 proposal.md（Why）。现状与约束：

- 新版 /cw/ 分享页实测只调用 common-record-info、minutes/detail、query-timeline、query-summary-and-note 等接口，**不再调用** get-mul-summary-and-todo / get-smart-topic。
- query-summary-and-note 真实响应 data 顶层含 todo、deepseek_summary、template_summary、yuanbao_summary、official_template_summary 等；本会议室 todo 为 null（该会议本身无待办）。
- extractFromQuerySummaryAndNote 当前只解析 official_template_summary 与 summary_version，其余字段丢弃。
- common-record-info 响应含 meeting_code、record_creator、recordings[0]（view_count/download_count/size/cover_url/name）、allow_download、sharing_state、pwd、total_view_counts/total_download_counts；插件已提取 metadata.meeting_code 与 recording_info（整个 recordings[0]），但 popup 从未展示这些数据。
- 后台链路已通：response-handler 将 query-summary-and-note 与 common-record-info 响应整体缓存并传入 extractMeetingData；因此只需扩展 extractor/类型/UI，无需改动拦截、缓存与存储结构。
- 智能话题：分享只读页无入口、不发 get-smart-topic，插件被动拦截无法主动取数。

## Goals / Non-Goals

**Goals:**
- 新版页面下，待办事项（todo_items）能从 query-summary-and-note 提取。
- 新版页面下，DeepSeek / 模板 / 元宝纪要能提取到对应 *_summary_data。
- 类型具名化，减少 unknown 漂移。
- 展示页面已提供、插件已缓存但未使用的录制元数据（会议号、创建者、观看/下载、大小、封面、分享权限）。
- 无数据且无法取数时，UI 给用户可操作的引导（智能话题/待办）。

**Non-Goals:**
- 不实现主动拉取或模拟页面点击以获取智能话题（页面侧行为无法在插件内改变）。
- 不改动后台拦截、缓存键、存储结构。
- 不处理旧版页面（已由旧链路覆盖）。
- 不改动统计卡与纪要卡的既有布局（元数据以新增卡片/行的方式融入）。

## Decisions

**D1: 提取位置 —— 扩展 extractFromQuerySummaryAndNote，并抽取共享 todo 提取助手。**
query-summary-and-note 的 data.todo 与旧链路 data.todo 结构相同（类型注释已声明）。将 todo_list 转换抽成共享助手 extractTodoItems(todo)，供 extractFromMulSummaryAndTodo 与 extractFromQuerySummaryAndNote 复用，避免两处逻辑漂移。
备选：在 response-handler 中把 query 响应改写后喂给 extractFromMulSummaryAndTodo —— 淘汰：结构不匹配（后者按 three-slot 组织），且会使提取路径隐晦。

**D2: 纪要提取 —— 复用 extractAISummary。**
DeepSeek / 模板 / 元宝纪要与旧链路同构（Partial<SummaryDataBase>），直接复用现有 extractAISummary，行为与旧链路完全一致（含 summary_status 保留，供 UI 判定）。

**D3: 类型收紧 —— 具名内联结构 + 引用。**
在 QuerySummaryAndNoteResponse.data 中将 todo 定义为可为 null 的 {todo_list?, todo_status?} 结构、deepseek_summary/template_summary/yuanbao_summary 定义为 Partial<SummaryDataBase>（与 GetMulSummaryAndTodoResponse 保持一致），削减 unknown。

**D4: 新旧链路合并策略 —— 拼接而非覆盖。**
extractMeetingData 合并 todo_items 时对新旧两路结果做 concat；避免任一链路数据被另一链路整体覆盖。

**D5: 智能话题引导 —— 纯 UI 提示，不加依赖。**
OverviewView（及样式）在 smart_topics 为空且无 get-smart-topic 响应时，显示「请先在腾讯会议记录页打开『智能话题』标签」提示；statistics.topics 与 smart_topics 均空时仅提示一次。

**D6: 录制元数据展示 —— 提取层补两个字段，展示层新增一行 + 一张卡。**
- 数据取舍：会议号直接用已有 metadata.meeting_code；观看/下载/大小/封面/录制名直接用已有 recording_info（RecordingInfo 已含这些字段），避免重复结构；只新增 creator 与 share_info 两个提取字段。
  - creator：从 record_creator 转换 { uid, name, app_id }（name 取 creator_name/creator_nick_name/creator_name_v2 首个非空，兜底 appId）。
  - share_info：{ allow_download, sharing_state, has_password (pwd 或 sharing_pwd 非空), total_view_count, total_download_count }（total_view_counts/total_download_counts 为字符串数字，转 number）。
- 展示：会议信息卡新增「会议号」「创建者」两行（有值才渲染）；新增「录制信息」卡展示封面缩略图 + 录制名称 + 时长 + 大小 + 观看次数 + 下载次数 + 「允许/不允许下载」「需密码/无需密码」标签。
- 备选：把观看/下载/大小塞进现有统计卡 —— 淘汰：统计卡是会议维度的六项指标，录制维度的信息放独立卡片更清晰，且统计数据语义不同（官方统计卡是转写/章节等）。

**D7: 待办空态引导 —— 与智能话题同款提示。**
待办无数据且无 get-mul-summary-and-todo / query-summary-and-note 的 todo 时，在 AI 纪要状态卡下提示「待办可能尚未生成，或需在腾讯会议页面查看」。

**D8: AI 纪要统一解包 —— unwrapSummary 助手。**
query-summary-and-note 的 deepseek_summary 为包装结构（正文在 topic_summary，元信息在外层）。新增 unwrapSummary(raw) 助手：若 raw.topic_summary 存在，则以其承载 begin_summary/sub_points/end_summary，元信息（summary_status、lang、model_status、custom_summary、orig_custom_summary）取包装层；模板/元宝纪要沿用同一规则。
备选：在 extractAISummary 内统一处理包装 —— 淘汰：extractAISummary 同时服务旧链路，而旧链路已自行解包（deepseekWrapper），混在一起会让两条链路的语义互相污染。

**D9: 主题纪要状态改绑新版数据源。**
OverviewView 的「主题纪要」状态判定改为 topic_summary_data.summary_status === 2 或 deepseek_summary_data.summary_status === 2；展示内容优先使用解包后的 deepseek 纪要。
备选：新增独立的「主题摘要」卡片 —— 淘汰：与既有「AI 纪要状态」卡重复，且新版页面本身就是同一份数据换了载体。

**D10: 章节数量与时间轴解耦。**
chapters 字段保留 timeline_chapters 兜底（章节视图/导出仍可用），但 OverviewView 的「章节数量」与 statistics.chapters MUST 仅取 chapter_details 或 minutes.chapters；两者皆空时显示 0。时间轴事件如需展示，以独立指标呈现。
备选：彻底移除 timeline 兜底 —— 淘汰：时间轴事件对「时间轴」视图仍有展示价值，问题只在统计口径混用。

**D11: 待办兜底 —— 解析官方模板纪要「待办事项」章节。**
当结构化待办（query.data.todo / 旧链路 data.todo）未产出条目时，从 official_template_summary 的 markdown 中定位「待办事项」章节（正则兼容一到四级标题与中文序号，如「## 待办事项」「### 四、待办事项」），把章节内的列表项（- / * / 数字）解析为待办：条目文本去除 **@人名** 与 ** 标记后作为 todo_name，@人名 提取为 persons，按顺序生成 sort_by 与稳定的合成 todo_id（形如 md-todo-1）。章节边界以遇到下一个标题（# 开头）或文末为界。
优先级：结构化待办非空 → 仅用结构化；否则 markdown 兜底；两者皆无 → undefined。
备选：结构化与 markdown 结果合并 —— 淘汰：同一会议的两种来源内容高度重叠（KP4g34Y9f3 若同时解析会重复出条），合并会造成重复计数。
备选：解析其他章节（如「任务」「行动项」）—— 淘汰：官方模板结构不固定，先只认「待办事项」这一确定形态。

**D12: 兜底待办的 @人名 边界规则（按字符类别）。**
markdown 兜底解析中，人名不能用「空白即结束」的规则（会截断含空格的英文名）。改为按人名首字符类别判定边界：
- 中文/日韩起始（如「@张三」「@全体参会人员」「@施歌(华为)」）→ 取开头连续的中日韩字符（含 ·），后续正文不并入；
- 英文/数字起始（如「@Rongzhi Gu」「@xxj」）→ 取连续的非中日韩词（允许内部空格），遇到中日韩字符或句末标点结束。
提取结果再统一清理尾部标点与空白。todo_name 的清洗使用同一套匹配规则，保证不残留 @片段。
备选：仅放宽为「到下一个 @ 或行尾」——淘汰：会把「@张三 负责跟进」的人名后正文一起纳入。
备选：白名单匹配已知人名——淘汰：人名无固定集合，无法枚举。

**D13: AI 纪要状态卡条件化 + SummaryView 判定一致性。**
概览「AI 纪要状态」卡由恒定三行改为条件渲染：卡仅当 hasTopicSummary || hasChapterSummary || hasSpeakerSummary 任一为真时渲染（内含主题纪要内容块，随卡显示）。主题纪要判定沿用 D9（含 deepseek 解包）；分章节/发言人仍由旧链路数据决定（旧页面可用时正常显示）。
同时修正 SummaryView 的 hasTopicSummary，使其与 D9 相同（topic_summary_data 或 deepseek_summary_data 的 summary_status 为 2），保证概览与纪要视图对「主题纪要」状态一致（当前两处不一致：概览已接 deepseek，纪要页未接，会出现概览“已生成”而纪要页“待生成”）。
备选：彻底删除状态卡（方案二）——淘汰：旧版页面仍能获取分章节/发言人纪要，完全删除会丢失旧页面在概览中的能力。
备选：仅保留主题纪要一行（方案三）——淘汰：旧页面两类纪要既已获取，条件渲染已能自然展示，无需删行。

**D14: 统计视图接入时间轴（新版页面兜底内容）。**
新版页面三类统计（话题/发言/章节）依赖旧 API，全部不可得，统计视图仅剩标题。query-timeline 时间轴事件在实测样本稳定可得（5~11 个事件），作为独立「时间轴」区块接入 ChaptersView：数据源直接用 meetingData.timeline_chapters（与 chapters 解耦，不依赖 chapters_source），垂直时间线渲染（起始时间、时长、事件标题与摘要），并在区块标题标注「时间轴 · 非章节」。
hasAnyData 计入 hasTimeline；全部无数据时空态文案改为说明性文字，避免「请等待加载」的误导。
备选：把时间轴并入「章节」图 —— 淘汰：与 D10（章节口径）矛盾，会重新引入口径混淆。

**D15: 概览统计卡固定为四项。**
「智能话题」在 16 个实测样本（新版分享页）全部为 0，属于僵尸项；「待办事项」仅 4/16 样本有值，多数会议要求以 0 占位。概览统计卡固定移除这两项，保留 4 项：转写字数 / 参与人数 / 章节数量 / 转写段落，网格由 3 列改为 2 列（2x2）。
数据层不受影响：smart_topics 与 todo_items 照常提取与存储；待办仍在 SummaryView 待办卡展示（含正文 markdown 兜底）。
备选：动态隐藏（有数据才显示）——用户已在方式一/方式二中选择固定移除，统计卡更稳定。

## 实测证据（公开样本）

- https://meeting.tencent.com/cw/KP4g34Y9f3 （PaddlePaddle PFCC Meeting）：22 个真实请求；query-summary-and-note.data.todo 含 8 条待办（todo_status=2），修复后 extractor 提取 8 条；deepseek_summary.summary_template_title="主题摘要"、summary_template_id="8"，正文在 topic_summary（长文本 + 4 个要点），当前实现解包前产出空壳；query-timeline 5 个事件。
- https://meeting.tencent.com/cw/l5kaPEWp9b （空模板会议）：官方章节 0，但 query-timeline 9 个事件 —— 直接证明时间轴事件不等于章节。
- https://meeting.tencent.com/cw/2BYLvJvdc5 、/cw/KPLm9GLYc8 （AReaL Community Meetup 其他期）：24 个请求；data.todo 为 null，兜底分别解析出 3 条与 4 条待办，与页面「待办事项」逐条一致；其中 2BYLvJvdc5 暴露英文人名被截断（@Rongzhi Gu → Rongzhi），驱动 D12。
- https://meeting.tencent.com/cw/NxOE3zRm59 （AReaL Community Meetup）：24 个请求；data.todo 为 null，但 official_template_summary（「智能总结」，40 段 / 2217 字）正文含「四、待办事项」5 条以上（带 @傅炜 / @李家乐）；minutes/detail 4 页共 408 段转写；query-timeline 10 个事件 —— 用于验证待办来源②与分页合并。
- 两个样本均未调用 get-chapter / get-mul-summary-and-todo / get-smart-topic，印证新版分享页的数据源已迁移。
- 路径实测：meeting.tencent.com/dm/xxx 重定向至「加入会议」页（入会链接，非分享页）；crm/ 会重定向到 cw/；故分享页路径为 cw / ct / crm，dm 无需支持。

## Risks / Trade-offs

- [data.todo 结构假设] → 已由公开样本 KP4g34Y9f3 验证：8 条待办、字段与旧链路同构（todo_id/todo_name/todo_time/background/persons/engine_type/sort_by），风险关闭。
- [deepseek_summary 包装层假设] → 已由公开样本验证为 topic_summary 包装；解包助手需同时兼容"直接结构"（如旧链路或未来版本）避免过度依赖包装。
- [智能话题在只读分享页无法获取，用户可能误以为功能坏了] → UI 提示 + README/USER_GUIDE 说明该限制。
- [多模型纪要字段多数为 null，可能产生空卡片] → 提取为 undefined（不填充空对象），沿用现有 summary_status === 2 判定，不产生空卡片。
- [录制元数据字段类型不一致（size/view_count 可能是字符串或数字）] → 展示层统一用格式化函数容错（parseNumber + formatBytes），无效值直接隐藏该项。
- [封面图加载失败或过期签名] → 图片 onError 隐藏，不影响卡片其余内容。
- [分章节纪要与发言人观点在新版页面的对应字段未确认（样本中 graphic_template_summary / voice_recorder_summary 均为 null）] → 状态卡在字段确认前保持「待生成」语义，不误报已生成；后续拿到非 null 样本再补映射，不影响本次任务划分。
- [markdown 待办解析依赖标题与列表格式，腾讯可能调整文案] → 正则兼容多种标题层级与列表符号；解析失败的条目跳过；该来源仅为兜底，不影响结构化来源。
- [兜底待办缺少 todo_id/时间/背景等结构化字段] → 生成稳定合成 ID，其余字段留空，UI 仅展示名称与相关人员，不显示空字段。
- [章节数量修正后可能从有值变为 0（新版页面普遍无章节数据）] → 这是与官方口径对齐的预期行为；提示文案需说明"章节数据需页面生成智能章节后才可得"，避免用户误以为功能退化。

## Migration Plan

- 增量改动：只改 src/utils/extractor.ts（共享助手 + query 提取扩展 + common-record-info 扩展 + 合并）、src/types/meeting.ts（类型收紧 + creator/share_info）、src/popup/components/views/OverviewView.tsx（新增行/卡/提示）及 OverviewView.module.css 与测试。
- 不破坏现有数据结构与旧链路；回滚只需还原上述文件。
- 发布前跑 npm test（jest）与 tsc --noEmit。

## Open Questions

- 新版页面"分章节纪要"与"发言人观点"对应的具体字段（疑似 graphic_template_summary / voice_recorder_summary）：待有非 null 的公开样本后再补映射，仅影响状态卡显示，不影响本 change 的任务与规格。
- 官方页面"统计数据"卡（含章节数量）在公开分享页不可见，其数据来源（登录/创建者视角）未确认；当前以"章节数量仅取会议章节数据"的保守口径对齐。
