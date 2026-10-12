## Purpose

定义从腾讯会议新版云录屏页面的 query-summary-and-note API 中提取 DeepSeek、模板、元宝等多模型 AI 纪要的行为契约（含包装结构解包与状态判定），保证新版页面下多模型纪要功能与旧版一致。

## ADDED Requirements

### Requirement: 提取 DeepSeek 纪要（含包装结构解包）

插件从 query-summary-and-note 响应的 data.deepseek_summary 中提取 DeepSeek 纪要。该字段为包装结构：正文位于 deepseek_summary.topic_summary（begin_summary、sub_points、end_summary），包装层提供 summary_status、lang、model_status、custom_summary、orig_custom_summary、summary_template_title。插件 MUST 先解包 topic_summary 再映射为 deepseek_summary_data，使 begin_summary/sub_points/end_summary 来自 topic_summary，summary_status 等元信息来自包装层。

#### Scenario: 新版接口返回包装结构的 DeepSeek 纪要

- **WHEN** data.deepseek_summary 含 topic_summary.begin_summary 与 topic_summary.sub_points
- **THEN** deepseek_summary_data.begin_summary 等于 topic_summary.begin_summary，sub_points 条数与源一致，summary_status 取自包装层

#### Scenario: 包装层存在但 topic_summary 缺失

- **WHEN** data.deepseek_summary 存在但 topic_summary 为空或缺失
- **THEN** 回退使用包装层的 custom_summary/orig_custom_summary；若三者皆空则不产生纪要数据

#### Scenario: DeepSeek 纪要缺失

- **WHEN** data.deepseek_summary 为 null、undefined 或空对象
- **THEN** deepseek_summary_data 保持未定义，不产生错误

### Requirement: 提取模板纪要

插件从 query-summary-and-note 响应的 data.template_summary 中提取模板纪要并填充 template_summary_data；若该字段同样是包装结构（含 topic_summary），按 DeepSeek 相同的解包规则处理。

#### Scenario: 新版接口返回模板纪要

- **WHEN** data.template_summary 为有效对象（直接结构或包装结构）
- **THEN** template_summary_data 被填充且内容非空

#### Scenario: 模板纪要缺失

- **WHEN** data.template_summary 为 null、undefined 或空对象
- **THEN** template_summary_data 保持未定义，不产生错误

### Requirement: 提取元宝纪要

插件从 query-summary-and-note 响应的 data.yuanbao_summary 中提取元宝纪要并填充 yuanbao_summary_data，解包规则同 DeepSeek 纪要。

#### Scenario: 新版接口返回元宝纪要

- **WHEN** data.yuanbao_summary 为有效对象
- **THEN** yuanbao_summary_data 被填充

#### Scenario: 元宝纪要缺失

- **WHEN** data.yuanbao_summary 为 null、undefined 或空对象
- **THEN** yuanbao_summary_data 保持未定义，不产生错误

### Requirement: AI 纪要状态与新版页面数据源一致

新版页面不调用 get-mul-summary-and-todo，因此「主题纪要」状态 MUST 依据 query-summary-and-note 的 deepseek_summary.summary_status 判定：字段存在且为 2 时展示「已生成」，否则展示「待生成」。分章节纪要与发言人观点的状态判定 MUST NOT 因数据源缺失而误报「已生成」；在确认其新版对应字段前，保持待生成语义。

#### Scenario: 新页面已生成主题摘要

- **WHEN** data.deepseek_summary.summary_status 为 2（公开样本 PFCC Meeting 即为此情形）
- **THEN** 概览视图「主题纪要」显示「已生成」，并可查看解包后的要点内容

#### Scenario: 新版接口未返回主题摘要

- **WHEN** data.deepseek_summary 为 null 或 summary_status 不为 2
- **THEN** 「主题纪要」显示「待生成」

#### Scenario: 分章节纪要与发言人观点字段未确认

- **WHEN** 新版接口未返回可识别的分章节/发言人观点数据
- **THEN** 对应状态显示「待生成」，不因其他纪要字段存在而误报已生成


### Requirement: AI 纪要状态卡条件展示

概览视图「AI 纪要状态」卡 MUST 仅在至少一项纪要已生成（summary_status 为 2）时显示；全部未生成或数据不可得时，MUST 隐藏整卡（包括各状态行），不向用户展示恒定的「待生成」。

#### Scenario: 存在已生成的纪要

- **WHEN** 任一纪要（主题/分章节/发言人）summary_status 为 2
- **THEN** 状态卡显示，且仅展示有数据的行（如主题纪要行及其内容块）

#### Scenario: 全部纪要未生成

- **WHEN** 三项纪要均未生成或数据不可得（新版页面典型情形）
- **THEN** 「AI 纪要状态」整卡隐藏，不显示三行「待生成」

### Requirement: 主题纪要判定跨视图一致

概览视图与纪要视图对「主题纪要」是否已生成的判定 MUST 一致，均把新版 query 接口的 DeepSeek 解包结果计入（deepseek_summary_data.summary_status === 2）。

#### Scenario: 新版页面存在 DeepSeek 主题摘要

- **WHEN** deepseek_summary_data.summary_status 为 2
- **THEN** 概览视图与纪要视图均把主题纪要标为已生成
### Requirement: 状态未就绪时不生成纪要数据

当纪要数据存在但 summary_status 未达到成功（2）时，对应 *_summary_data 不向 UI 展示为「已生成」。

#### Scenario: 纪要生成中

- **WHEN** data.deepseek_summary.summary_status 等字段不等于 2
- **THEN** 对应纪要卡片保持「待生成」状态或不可见，不展示不完整内容
