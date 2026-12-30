/**
 * 会议纪要生成工具
 */

import type { MeetingData } from '../../types/meeting';
import { formatTimestamp } from '../../utils/extractor';
import { buildChapterInfos } from '../../utils/chapter-stats';
import { officialTemplateSummaryToMarkdown } from './markdown';

/**
 * Strip HTML tags and convert to plain text
 * Used for custom_summary fields that contain HTML
 */
function stripHtml(html: string): string {
  if (!html || !html.trim()) return '';

  // 先处理特殊标签
  let text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<li>/gi, '- ');

  // 反复移除所有HTML标签，防止嵌套标签绕过（如 <scrip<script>...</script>t>）
  let previous: string;
  do {
    previous = text;
    text = text.replace(/<[^>]*>/g, '');
  } while (text !== previous);

  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

/**
 * 格式化时间（毫秒 -> HH:MM:SS 或 MM:SS）
 */
function formatTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * 格式化日期时间
 */
function formatDateTime(dateString: string): string {
  try {
    const date = new Date(dateString);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}/${month}/${day} ${hours}:${minutes}`;
  } catch {
    return dateString;
  }
}

/**
 * 格式化时长
 */
function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts: string[] = [];
  if (hours > 0) {
    parts.push(`${hours}小时`);
  }
  if (minutes > 0) {
    parts.push(`${minutes}分钟`);
  }
  if (seconds > 0 && hours === 0) {
    parts.push(`${seconds}秒`);
  }

  return parts.join('') || '0秒';
}

/**
 * 生成 Markdown 格式的会议纪要
 */
export function generateMarkdownMinutes(meetingData: MeetingData): string {
  let minutes = `# ${meetingData.metadata.title}\n\n`;

  // 会议信息
  minutes += `## 会议信息\n\n`;
  minutes += `- **会议 ID**: ${meetingData.metadata.meeting_id}\n`;
  if (meetingData.metadata.start_time) {
    minutes += `- **开始时间**: ${formatDateTime(new Date(meetingData.metadata.start_time).toISOString())}\n`;
  }
  if (meetingData.metadata.duration) {
    minutes += `- **会议时长**: ${formatDuration(meetingData.metadata.duration)}\n`;
  }
  if (meetingData.participants && meetingData.participants.length > 0) {
    minutes += `- **参与人数**: ${meetingData.participants.length} 人\n`;
  }
  minutes += `\n`;

  // AI 纪要
  if (meetingData.summary) {
    minutes += `## 会议纪要\n\n${meetingData.summary}\n\n`;
  }

  // 完整纪要（如果有）
  if (meetingData.full_summary) {
    minutes += `## 详细纪要\n\n${meetingData.full_summary.full_summary}\n\n`;
  }

  // 官方模板纪要（新版 API，LLM 生成的 Markdown 格式）
  if (
    meetingData.official_template_summary_data &&
    meetingData.official_template_summary_data.status === 2
  ) {
    minutes += `## ${meetingData.official_template_summary_data.summary_template_title || '智能总结'}\n\n`;
    const officialMarkdown = officialTemplateSummaryToMarkdown(
      meetingData.official_template_summary_data
    );
    minutes +=
      officialMarkdown.replace(/^#\s[^\n]*\n+/, '').trim() + '\n\n';
  }

  // 图文总结（新版 API，结构化 JSON，转为标题 + 列表）
  if (
    meetingData.graphic_template_summary_data &&
    meetingData.graphic_template_summary_data.status === 2 &&
    (meetingData.graphic_template_summary_data.components.length > 0 ||
      meetingData.graphic_template_summary_data.raw_text)
  ) {
    const g = meetingData.graphic_template_summary_data;
    minutes += `## ${g.summary_template_title || '图文总结'}\n\n`;
    if (g.theme) minutes += `**主题**：${g.theme}\n\n`;
    if (g.description) minutes += `**摘要**：${g.description}\n\n`;
    if (g.speaker) minutes += `**发言人**：${g.speaker}\n\n`;
    if (g.components.length > 0) {
      g.components.forEach((component) => {
        minutes += `### ${component.position_id}. ${component.title || '内容'}\n\n`;
        if (component.type === 'todos' && component.items && component.items.length > 0) {
          component.items.forEach((it) => {
            const owners = it.owners.length > 0 ? ` @${it.owners.join('、')}` : '';
            minutes += `- ${it.task}${owners}\n`;
          });
          minutes += '\n';
        } else if (component.type === 'columns' && component.columns && component.columns.length > 0) {
          component.columns.forEach((col) => {
            if (col.sub_title) minutes += `#### ${col.sub_title}\n\n`;
            col.items.forEach((item) => {
              minutes += `- ${item}\n`;
            });
            minutes += '\n';
          });
        } else {
          (component.content || []).forEach((item) => {
            minutes += `- ${item}\n`;
          });
          minutes += '\n';
        }
      });
    } else if (g.raw_text) {
      minutes += g.raw_text + '\n\n';
    }
  }

  // 主题纪要（新增）
  if (
    meetingData.topic_summary_data &&
    meetingData.topic_summary_data.summary_status === 2
  ) {
    minutes += `## 主题纪要\n\n`;

    // 自定义纪要（优先显示）
    if (meetingData.topic_summary_data.custom_summary) {
      minutes += `### 自定义纪要\n\n`;
      minutes +=
        stripHtml(meetingData.topic_summary_data.custom_summary) + '\n\n';
    }

    if (meetingData.topic_summary_data.begin_summary) {
      minutes += `### 开场总结\n\n${meetingData.topic_summary_data.begin_summary}\n\n`;
    }
    if (
      meetingData.topic_summary_data.sub_points &&
      meetingData.topic_summary_data.sub_points.length > 0
    ) {
      minutes += `### 核心要点\n\n`;
      meetingData.topic_summary_data.sub_points
        .filter(
          (point) => point.sub_point_title || point.sub_point_vec_items?.length
        )
        .forEach((point, index) => {
          minutes += `#### ${index + 1}. ${point.sub_point_title || '无标题'}\n\n`;
          if (point.sub_point_vec_items?.length > 0) {
            point.sub_point_vec_items.forEach((item) => {
              minutes += `- ${item.point}\n`;
            });
            minutes += `\n`;
          }
        });
    }
    if (meetingData.topic_summary_data.end_summary) {
      minutes += `### 结束总结\n\n${meetingData.topic_summary_data.end_summary}\n\n`;
    }
  }

  // DeepSeek 纪要（优先级最高）
  if (
    meetingData.deepseek_summary_data &&
    meetingData.deepseek_summary_data.summary_status === 2
  ) {
    minutes += `## 🤖 DeepSeek 智能纪要\n\n`;

    if (meetingData.deepseek_summary_data.custom_summary) {
      minutes += `### 自定义纪要\n\n`;
      minutes +=
        stripHtml(meetingData.deepseek_summary_data.custom_summary) + '\n\n';
    }

    if (meetingData.deepseek_summary_data.begin_summary) {
      minutes += `### 开场总结\n\n${meetingData.deepseek_summary_data.begin_summary}\n\n`;
    }

    if (meetingData.deepseek_summary_data.sub_points?.length > 0) {
      minutes += `### 核心要点\n\n`;
      meetingData.deepseek_summary_data.sub_points.forEach((point, index) => {
        minutes += `#### ${index + 1}. ${point.sub_point_title || '无标题'}\n\n`;
        if (point.sub_point_vec_items?.length > 0) {
          point.sub_point_vec_items.forEach((item) => {
            minutes += `- ${item.point}\n`;
          });
          minutes += `\n`;
        }
      });
    }

    if (meetingData.deepseek_summary_data.end_summary) {
      minutes += `### 结束总结\n\n${meetingData.deepseek_summary_data.end_summary}\n\n`;
    }
  }

  // 模板纪要（2026-12：Markdown 载荷）
  if (
    meetingData.template_summary_data &&
    meetingData.template_summary_data.summary_status === 2 &&
    meetingData.template_summary_data.summary
  ) {
    minutes += `## 📝 模板纪要\n\n`;
    if (meetingData.template_summary_data.summary_template_title) {
      minutes += `> 模板：${meetingData.template_summary_data.summary_template_title}\n\n`;
    }
    minutes += meetingData.template_summary_data.summary + '\n\n';
  }

  // DSV3 纪要
  if (
    meetingData.dsv3_summary_data &&
    meetingData.dsv3_summary_data.summary_status === 2
  ) {
    minutes += `## 💡 DSV3 智能纪要\n\n`;

    if (meetingData.dsv3_summary_data.custom_summary) {
      minutes += `### 自定义纪要\n\n`;
      minutes +=
        stripHtml(meetingData.dsv3_summary_data.custom_summary) + '\n\n';
    }

    if (meetingData.dsv3_summary_data.begin_summary) {
      minutes += `### 开场总结\n\n${meetingData.dsv3_summary_data.begin_summary}\n\n`;
    }

    if (meetingData.dsv3_summary_data.sub_points?.length > 0) {
      minutes += `### 核心要点\n\n`;
      meetingData.dsv3_summary_data.sub_points.forEach((point, index) => {
        minutes += `#### ${index + 1}. ${point.sub_point_title || '无标题'}\n\n`;
        if (point.sub_point_vec_items?.length > 0) {
          point.sub_point_vec_items.forEach((item) => {
            minutes += `- ${item.point}\n`;
          });
          minutes += `\n`;
        }
      });
    }

    if (meetingData.dsv3_summary_data.end_summary) {
      minutes += `### 结束总结\n\n${meetingData.dsv3_summary_data.end_summary}\n\n`;
    }
  }

  // QW 纪要
  if (
    meetingData.qw_summary_data &&
    meetingData.qw_summary_data.summary_status === 2
  ) {
    minutes += `## 🔮 QW 智能纪要\n\n`;

    if (meetingData.qw_summary_data.custom_summary) {
      minutes += `### 自定义纪要\n\n`;
      minutes += stripHtml(meetingData.qw_summary_data.custom_summary) + '\n\n';
    }

    if (meetingData.qw_summary_data.begin_summary) {
      minutes += `### 开场总结\n\n${meetingData.qw_summary_data.begin_summary}\n\n`;
    }

    if (meetingData.qw_summary_data.sub_points?.length > 0) {
      minutes += `### 核心要点\n\n`;
      meetingData.qw_summary_data.sub_points.forEach((point, index) => {
        minutes += `#### ${index + 1}. ${point.sub_point_title || '无标题'}\n\n`;
        if (point.sub_point_vec_items?.length > 0) {
          point.sub_point_vec_items.forEach((item) => {
            minutes += `- ${item.point}\n`;
          });
          minutes += `\n`;
        }
      });
    }

    if (meetingData.qw_summary_data.end_summary) {
      minutes += `### 结束总结\n\n${meetingData.qw_summary_data.end_summary}\n\n`;
    }
  }

  // 元宝纪要（2026-12：Markdown 载荷）
  if (
    meetingData.yuanbao_summary_data &&
    meetingData.yuanbao_summary_data.summary_status === 2 &&
    meetingData.yuanbao_summary_data.summary
  ) {
    minutes += `## 💰 元宝智能纪要\n\n`;
    if (meetingData.yuanbao_summary_data.model_version) {
      minutes += `> 模型版本：v${meetingData.yuanbao_summary_data.model_version}\n\n`;
    }
    minutes += meetingData.yuanbao_summary_data.summary + '\n\n';
  }

  // 分章节纪要（新增）
  if (
    meetingData.chapter_summary_data &&
    meetingData.chapter_summary_data.summary_status === 2 &&
    meetingData.chapter_summary_data.summary_list.length > 0
  ) {
    minutes += `## 分章节纪要\n\n`;

    // 自定义纪要（优先显示）
    if (meetingData.chapter_summary_data.custom_summary) {
      minutes += `### 自定义章节纪要\n\n`;
      minutes +=
        stripHtml(meetingData.chapter_summary_data.custom_summary) + '\n\n';
    }

    meetingData.chapter_summary_data.summary_list.forEach((chapter, index) => {
      minutes += `### 第 ${index + 1} 章: ${chapter.title || '无标题'}\n\n`;
      minutes += `${chapter.summary || '无内容'}\n\n`;
    });
  }

  // 发言人观点（新增）
  if (
    meetingData.speaker_summary_data &&
    meetingData.speaker_summary_data.summary_status === 2 &&
    meetingData.speaker_summary_data.speakers_opinions.length > 0
  ) {
    minutes += `## 发言人观点\n\n`;
    meetingData.speaker_summary_data.speakers_opinions.forEach((speaker) => {
      minutes += `### 👤 ${speaker.speaker_id || '未知发言人'}\n\n`;
      if (speaker.sub_points && speaker.sub_points.length > 0) {
        speaker.sub_points.forEach((subPoint) => {
          minutes += `#### ${subPoint.sub_point_title || '无标题'}\n\n`;
          if (
            subPoint.sub_point_vec_items &&
            subPoint.sub_point_vec_items.length > 0
          ) {
            subPoint.sub_point_vec_items.forEach((item) => {
              minutes += `- ${item.point || '无内容'}\n`;
            });
            minutes += `\n`;
          }
        });
      } else {
        minutes += `该发言人暂无记录观点\n\n`;
      }
    });
  }

  // 待办事项（旧格式，向后兼容）
  if (meetingData.todo_list && meetingData.todo_list.length > 0) {
    minutes += `## 待办事项\n\n`;
    meetingData.todo_list.forEach((todo, index) => {
      const status = todo.status === 1 ? '[x]' : '[ ]';
      minutes += `${index + 1}. ${status} ${todo.content}`;
      if (todo.assignee) {
        minutes += ` (负责人: ${todo.assignee})`;
      }
      if (todo.due_date) {
        minutes += ` (截止: ${todo.due_date})`;
      }
      minutes += `\n`;
    });
    minutes += `\n`;
  }

  // 待办事项（新格式）
  if (meetingData.todo_items && meetingData.todo_items.length > 0) {
    minutes += `## 待办事项\n\n`;
    meetingData.todo_items.forEach((todo, index) => {
      minutes += `### ${index + 1}. ${todo.todo_name || '无标题'}\n\n`;
      if (todo.todo_time) {
        minutes += `**时间**: ${todo.todo_time}\n\n`;
      }
      if (todo.persons && todo.persons.length > 0) {
        minutes += `**相关人员**: ${todo.persons.join(', ')}\n\n`;
      }
      if (todo.background) {
        minutes += `**背景**: ${todo.background}\n\n`;
      }
    });
  }

  // 智能话题（新增）
  if (meetingData.smart_topics && meetingData.smart_topics.length > 0) {
    minutes += `## 智能话题\n\n`;
    meetingData.smart_topics.forEach((topic, index) => {
      minutes += `### ${index + 1}. ${topic.topic_name}\n\n`;
      minutes += `**占比**: ${(topic.percentage * 100).toFixed(1)}%\n\n`;
      if (topic.scope && topic.scope.length > 0) {
        minutes += `**相关时间段**:\n`;
        // 合并连续时间段：当一段的 end_time 等于下一段的 start_time 时合并
        const mergedRanges: Array<{ start: number; end: number }> = [];
        for (const range of topic.scope) {
          const startMs = parseInt(range.start_time);
          const endMs = parseInt(range.end_time);
          if (mergedRanges.length > 0 && mergedRanges[mergedRanges.length - 1].end === startMs) {
            mergedRanges[mergedRanges.length - 1].end = endMs;
          } else {
            mergedRanges.push({ start: startMs, end: endMs });
          }
        }
        mergedRanges.forEach((range) => {
          minutes += `- ${formatTime(range.start)} - ${formatTime(range.end)}\n`;
        });
        minutes += `\n`;
      }
    });
  }

  // 章节内容
  if (meetingData.chapters && meetingData.chapters.length > 0) {
    minutes += `## 会议章节\n\n`;
    // 起止时间统一由 buildChapterInfos 派生，与统计视图/旧缓存回退共用同一实现
    const chapterInfos = buildChapterInfos(meetingData.chapters, {
      meetingDuration: meetingData.metadata?.duration || 0,
      chapterDetails: meetingData.chapter_details,
    });
    chapterInfos.forEach((chapter, index) => {
      minutes += `### ${index + 1}. ${escapeMarkdownHeading(chapter.title)}\n\n`;
      if (chapter.summary) {
        minutes += `${chapter.summary}\n\n`;
      }
      minutes += `*${formatTime(chapter.startTime)} - ${formatTime(chapter.endTime)}*\n\n`;
    });
  }

  // 转写内容（新增）
  if (meetingData.transcript && meetingData.transcript.length > 0) {
    minutes += `## 会议转写\n\n`;
    meetingData.transcript.forEach((segment) => {
      const timeStamp = formatTime(segment.start_time);
      const speaker = segment.speaker || '未知发言人';
      minutes += `**[${timeStamp}] ${speaker}**: ${segment.text}\n\n`;
    });
  }

  // 参与者
  if (meetingData.participants && meetingData.participants.length > 0) {
    minutes += `## 参与者\n\n`;
    meetingData.participants.forEach((participant) => {
      minutes += `- ${participant.user_name}\n`;
    });
    minutes += `\n`;
  }


  // 聊天记录
  if (meetingData.chat_messages && meetingData.chat_messages.length > 0) {
    minutes += `## 聊天记录\n\n`;
    meetingData.chat_messages.forEach((msg) => {
      const time = formatTimestamp(msg.timestamp);
      minutes += `**${msg.sender_name}** (${time}):\n`;
      minutes += `> ${msg.content}\n\n`;
    });
  }

  // 重点时刻
  if (meetingData.highlights && meetingData.highlights.length > 0) {
    minutes += `## 重点时刻\n\n`;
    meetingData.highlights.forEach((h) => {
      const time = formatTimestamp(h.timestamp);
      minutes += `- **[${time}]** ${h.description}\n`;
      if (h.content) {
        minutes += `  > ${h.content}\n`;
      }
    });
    minutes += `\n`;
  }
  return minutes;
}


/**
 * 转义Markdown特殊字符
 */
/**
 * 把任意文本安全地放入 Markdown ATX 标题（如 `### N. ${title}`）。
 *
 * 只做两件事，故意不做全量转义：
 *   1. 单行化：去除所有换行类字符（\r、\n、\u2028、\u2029、\x85、\v），
 *      否则标题内容可以「另起一行」伪造后续结构；
 *   2. 仅转义行首的 ATX 触发条件 `#{1,6}` 且其后跟空白（CommonMark 要求 `#` 后有空格），
 *      防止内容自己变成更高/更低层级标题。标题内部的 `*强调*`、`_` 等保持原样。
 *
 * 章节 title 可能来自用户转写内容（时间轴兜底章节取前 30 字），因此必须经过此函数。
 */
export function escapeMarkdownHeading(text: string): string {
  const singleLine = text
    .replace(/[\r\n\u2028\u2029\x85\v]+/g, ' ')
    .trim();
  return singleLine.replace(/^(#{1,6})(?=\s)/, '\\$1');
}

/**
 * 转义Markdown特殊字符
 */
export function escapeMarkdown(text: string): string {
  // 注意：这是「全量转义」，会把 *强调* 等正常行内标记变成可见符号；
  // 章节标题等「只需防止伪造结构」的场景请用下方 escapeMarkdownHeading。
  // 反转义HTML实体（因为extractor中已经转义过了）
  const unescaped = text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/');

  // 转义Markdown特殊字符
  return unescaped
    .replace(/\\/g, '\\\\')
    .replace(/\*/g, '\\*')
    .replace(/_/g, '\\_')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/#/g, '\\#')
    .replace(/\+/g, '\\+')
    .replace(/-/g, '\\-')
    .replace(/\./g, '\\.')
    .replace(/!/g, '\\!')
    .replace(/`/g, '\\`');
}

/**
 * 生成文件名
 */
export function generateFilename(data: MeetingData): string {
  // 清理标题，移除非法文件名字符
  const cleanTitle = data.metadata.title
    .replace(/[<>:"/\\|?*]/g, '')
    .replace(/\s+/g, '-')
    .substring(0, 50); // 限制长度

  // 生成日期
  const date = data.metadata.start_time
    ? new Date(data.metadata.start_time)
    : new Date();
  const dateStr = date.toISOString().split('T')[0]; // YYYY-MM-DD

  return `${cleanTitle}-${dateStr}.md`;
}

/**
 * 触发Markdown文件下载
 */
export function downloadMarkdown(content: string, filename: string): void {
  // 创建Blob
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  // 创建下载链接
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';

  // 触发下载
  document.body.appendChild(a);
  a.click();

  // 清理
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 100);
}

/**
 * 导出会议数据为Markdown文件
 */
export function exportToMarkdown(data: MeetingData): void {
  const markdown = generateMarkdownMinutes(data);
  const filename = generateFilename(data);

  downloadMarkdown(markdown, filename);
}

/**
 * 复制Markdown到剪贴板
 */
export function copyMarkdownToClipboard(data: MeetingData): Promise<void> {
  const markdown = generateMarkdownMinutes(data);
  return navigator.clipboard.writeText(markdown);
}
