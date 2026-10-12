## Purpose

定义插件从 common-record-info 响应提取并展示会议/录制元数据（会议号、创建者、观看/下载次数、录制大小、封面、分享权限）的行为契约，让用户无需打开腾讯会议页面即可查看完整录制信息。

## ADDED Requirements

### Requirement: 提取并展示会议号

插件展示会议信息中的会议号（meeting_code）；会议号缺失时不展示该行，不产生错误。

#### Scenario: 会议号存在

- **WHEN** common-record-info 响应 meeting_info.meeting_code 有值
- **THEN** popup 会议信息中展示该会议号

#### Scenario: 会议号缺失

- **WHEN** meeting_code 为空或缺失
- **THEN** 会议信息中不出现会议号行，其余信息正常展示

### Requirement: 提取并展示创建者信息

插件从 common-record-info 响应 record_creator 提取创建者（优先昵称/名称，其次 AppID/UID），并展示在会议信息中。

#### Scenario: 创建者信息存在

- **WHEN** record_creator 返回了创建者名称或昵称
- **THEN** 会议信息中展示创建者姓名

#### Scenario: 创建者名称为空

- **WHEN** record_creator 存在但名称、昵称均为空
- **THEN** 以 AppID 或 UID 兜底展示；全部缺失时不展示创建者行

### Requirement: 展示录制统计

插件展示录制观看次数、下载次数与大小；优先使用 recordings[0]（view_count/download_count/size），缺失时回退到 total_view_counts/total_download_counts；全缺失或零值时不展示对应项。

#### Scenario: 录制包含统计信息

- **WHEN** recordings[0] 含 view_count/download_count/size 且录音大小可格式化
- **THEN** 录制信息卡展示观看次数、下载次数与格式化后的大小（如 147.56 MB）

#### Scenario: 统计信息缺失或为零

- **WHEN** 字段缺失、无值或为零
- **THEN** 对应展示项隐藏，不影响其他项

### Requirement: 展示录制封面

插件在录制信息卡中展示录制封面（cover_url）；封面缺失时不展示图片。

#### Scenario: 封面地址存在

- **WHEN** recordings[0].cover_url 为有效地址
- **THEN** 录制信息卡展示封面缩略图

#### Scenario: 封面地址缺失

- **WHEN** cover_url 为空或无效
- **THEN** 不展示封面图，文本信息正常展示

### Requirement: 展示分享与下载权限状态

插件展示是否允许下载与是否需要密码；从 share_info（allow_download、sharing_state、pwd）推导，缺失时容忍。

#### Scenario: 有权限信息

- **WHEN** common-record-info 响应含 allow_download 与分享密码状态
- **THEN** 录制信息卡展示「允许/不允许下载」「无需密码/需密码」标签

#### Scenario: 权限信息缺失

- **WHEN** 字段缺失
- **THEN** 不展示权限标签，不产生错误

### Requirement: 无数据容忍性

所有新增展示项在数据缺失时必须静默隐藏，不得渲染空卡片或抛出错误，不得影响既有会议信息、统计数据与纪要区块。

#### Scenario: 会议整体无元数据

- **WHEN** common-record-info 未捕获或字段全部缺失
- **THEN** 页面布局与现有行为一致，仅显示有数据的区块
