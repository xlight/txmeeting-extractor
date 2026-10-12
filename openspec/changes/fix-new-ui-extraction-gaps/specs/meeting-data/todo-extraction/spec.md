## Purpose

定义从腾讯会议新版云录屏页面的 query-summary-and-note API 中提取并合并「待办事项」数据的行为契约，确保新版页面下插件待办功能可用。

## ADDED Requirements

### Requirement: 从新版查询接口提取待办事项

插件从 `query-summary-and-note` 响应的 `data.todo` 中提取待办事项。当 `todo` 存在且 `todo_status === 2` 时，提取 `todo_list` 中同时包含 `todo_id` 与 `todo_name` 的元素，映射为待办字段（`todo_id`、`todo_name`、`todo_time`、`background`、`persons`、`engine_type`、`sort_by`），并合并进会议数据的 `todo_items`。

#### Scenario: 新版接口返回已完成提取的待办列表

- **WHEN** `query-summary-and-note` 响应 `data.todo.todo_status` 为 2 且 `todo_list` 含有效待办
- **THEN** 会议数据 `todo_items` 包含转换后的待办条目，且 `todo_id` 与 `todo_name` 均非空

#### Scenario: 待办生成中或失败

- **WHEN** `query-summary-and-note` 响应 `data.todo` 缺失、为空，或 `todo_status` 不等于 2
- **THEN** 会议数据 `todo_items` 为空数组或保持未定义，不产生错误

#### Scenario: 待办条目缺少必要字段

- **WHEN** `todo_list` 中存在缺少 `todo_id` 或 `todo_name` 的元素
- **THEN** 该元素被过滤，其余有效元素正常提取

### Requirement: 保留旧链路待办提取

插件继续从 `get-mul-summary-and-todo` 响应（`data.todo`，仅 `summary_type=4` 或全量返回时）提取待办，作为旧版页面（/ct/ 或旧 /cw/）的兼容路径；两条链路的结果合并进同一 `todo_items` 字段。

#### Scenario: 旧版页面返回待办

- **WHEN** `get-mul-summary-and-todo` 响应 `data.todo.todo_status` 为 2 且含有效 `todo_list`
- **THEN** 会议数据 `todo_items` 包含对应待办条目

#### Scenario: 新旧两个接口同时返回待办

- **WHEN** 同一会议既有 `get-mul-summary-and-todo` 响应又捕获到 `query-summary-and-note` 响应且均含待办
- **THEN** 两条链路的待办合并，不相互覆盖产生丢失

### Requirement: 官方模板纪要 markdown 待办兜底解析

当结构化待办（query-summary-and-note 的 data.todo 与旧链路 get-mul-summary-and-todo 的 data.todo）均未产出有效条目时，插件 MUST 从 official_template_summary 的正文 markdown 解析「待办事项」章节作为兜底：定位章节标题（兼容「## 待办事项」「### 四、待办事项」「待办事项」等形态），把其后的列表项解析为待办条目——条目文本（去除 @人名 与加粗标记）作为 todo_name，@人名 提取为 persons，按出现顺序生成 sort_by 与稳定的 todo_id。结构化待办存在时 MUST NOT 使用 markdown 兜底，避免同一批待办重复出现。

#### Scenario: 结构化待办为空但正文含待办章节

- **WHEN** data.todo 与旧链路 todo 均无有效条目，且 official_template_summary 正文含「待办事项」章节（公开样本 NxOE3zRm59）
- **THEN** todo_items 包含从该章节解析出的条目，persons 含对应 @人名

#### Scenario: 结构化待办存在

- **WHEN** data.todo.todo_status 为 2 且含有效条目（公开样本 KP4g34Y9f3 的 8 条）
- **THEN** todo_items 仅来自结构化来源，markdown 兜底不参与，条目不重复

#### Scenario: 正文无待办章节

- **WHEN** official_template_summary 为空，或其正文不含「待办事项」章节
- **THEN** 不产生待办条目，不误报

#### Scenario: 章节边界

- **WHEN** 「待办事项」章节后紧跟新的一级或二级标题
- **THEN** 仅解析该章节内的列表项，不把后续章节内容当作待办

#### Scenario: 含空格的英文或复合人名

- **WHEN** 待办条目形如「…观测。 @Rongzhi Gu」（人名含空格，公开样本 crm/2BYLvJvdc5）
- **THEN** persons 完整包含「Rongzhi Gu」，不因空格截断

#### Scenario: 中文人名后紧跟正文

- **WHEN** 待办条目形如「@张三 负责跟进该事项」
- **THEN** persons 仅包含「张三」，不把后续正文并入人名
