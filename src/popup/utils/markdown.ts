/**
 * Markdown 生成工具函数
 * 将纪要数据转换为 Markdown 格式用于复制
 */

import {
  TopicSummaryData,
  ChapterSummaryData,
  SpeakerSummaryData,
  TodoItemData,
  OfficialTemplateSummaryData,
  GraphicTemplateSummaryData,
  GraphicComponent,
  SummaryImage,
} from '../../types/meeting';
import { buildSummaryBlocks } from './summary-blocks';

/**
 * 将主题纪要转换为 Markdown 格式
 */
export function topicSummaryToMarkdown(data: TopicSummaryData): string {
  const lines: string[] = ['# 💡 主题纪要\n'];

  // 开场总结
  if (data.begin_summary) {
    lines.push('## 开场总结\n');
    lines.push(data.begin_summary + '\n');
  }

  // 核心要点
  if (data.sub_points && data.sub_points.length > 0) {
    lines.push('## 核心要点\n');
    data.sub_points
      .filter(
        (point) => point.sub_point_title || point.sub_point_vec_items?.length
      )
      .forEach((point, index) => {
        lines.push(`### ${index + 1}. ${point.sub_point_title || '无标题'}\n`);
        if (point.sub_point_vec_items?.length > 0) {
          point.sub_point_vec_items.forEach((item) => {
            lines.push(`- ${item.point}`);
          });
          lines.push('');
        }
      });
  }

  // 结束总结
  if (data.end_summary) {
    lines.push('## 结束总结\n');
    lines.push(data.end_summary + '\n');
  }

  return lines.join('\n');
}

/**
 * 将分章节纪要转换为 Markdown 格式
 */
export function chapterSummaryToMarkdown(data: ChapterSummaryData): string {
  const lines: string[] = ['# 📑 分章节纪要\n'];

  if (data.summary_list && data.summary_list.length > 0) {
    data.summary_list.forEach((chapter, index) => {
      lines.push(`## 第 ${index + 1} 章: ${chapter.title}\n`);

      // 章节纪要
      lines.push(chapter.summary + '\n');
    });
  } else {
    lines.push('暂无章节纪要\n');
  }

  return lines.join('\n');
}

/**
 * 将发言人观点转换为 Markdown 格式
 */
export function speakerSummaryToMarkdown(data: SpeakerSummaryData): string {
  const lines: string[] = ['# 💬 发言人观点\n'];

  if (data.speakers_opinions && data.speakers_opinions.length > 0) {
    data.speakers_opinions.forEach((speaker) => {
      lines.push(`## 👤 ${speaker.speaker_id}\n`);

      if (speaker.sub_points && speaker.sub_points.length > 0) {
        speaker.sub_points.forEach((subPoint) => {
          lines.push(`### ${subPoint.sub_point_title}\n`);

          if (
            subPoint.sub_point_vec_items &&
            subPoint.sub_point_vec_items.length > 0
          ) {
            subPoint.sub_point_vec_items.forEach((item) => {
              lines.push(`- ${item.point}`);
            });
            lines.push(''); // 空行
          }
        });
      } else {
        lines.push('该发言人暂无记录观点\n');
      }
    });
  } else {
    lines.push('暂无发言人观点\n');
  }

  return lines.join('\n');
}

/**
 * 将待办事项列表转换为 Markdown 格式
 */
export function todosToMarkdown(todos: TodoItemData[]): string {
  const lines: string[] = ['# ✅ 待办事项\n'];

  if (todos && todos.length > 0) {
    todos.forEach((todo, index) => {
      lines.push(`## ${index + 1}. ${todo.todo_name}\n`);

      if (todo.todo_time) {
        lines.push(`**时间**: ${todo.todo_time}`);
      }

      if (todo.persons && todo.persons.length > 0) {
        lines.push(`**相关人员**: ${todo.persons.join(', ')}`);
      }

      if (todo.background) {
        lines.push(`**背景**: ${todo.background}`);
      }

      lines.push(''); // 空行
    });
  } else {
    lines.push('暂无待办事项\n');
  }

  return lines.join('\n');
}

/** 转义 Markdown 图片 alt 文本中的方括号与反斜杠 */
function escapeMarkdownAlt(text: string): string {
  const value = (text || '').trim();
  if (!value) return 'image';
  return value.replace(/([\\\[\]])/g, '\\$1');
}

/** 导出 URL 白名单：仅 http(s) 与相对 URL；拒绝尖括号/换行/控制字符 */
function isSafeExportUrl(url: string): boolean {
  const value = (url || '').trim();
  if (!value) return false;
  if (/[<>\r\n\u0000-\u001f]/.test(value)) return false;
  const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(value);
  if (scheme && !/^https?$/i.test(scheme[1])) return false;
  return true;
}

function imageToMarkdown(
  image: SummaryImage,
  includeSignedUrls: boolean
): string {
  const desc = (image.desc || '图片').trim();
  if (!includeSignedUrls) {
    return `> 🖼️ 图片：${desc}（已省略签名链接）`;
  }
  if (!isSafeExportUrl(image.url)) {
    return `图片：${desc}`;
  }
  return `![${escapeMarkdownAlt(desc)}](<${image.url.trim()}>)`;
}

/**
 * 将官方模板纪要转换为 Markdown（智能总结导出唯一生成器）
 * 按运行时派生的 blocks 保序输出正文、图片与内嵌图文总结
 */
export function officialTemplateSummaryToMarkdown(
  data: OfficialTemplateSummaryData,
  options: { includeSignedUrls?: boolean } = {}
): string {
  const includeSignedUrls = options.includeSignedUrls === true;
  const lines: string[] = [`# 📝 ${data.summary_template_title || '智能总结'}`, ''];
  const blocks = buildSummaryBlocks(data);
  if (blocks.length > 0) {
    for (const block of blocks) {
      if (block.kind === 'markdown') {
        lines.push(block.content.trim(), '');
      } else if (block.kind === 'images') {
        for (const image of block.images) {
          lines.push(imageToMarkdown(image, includeSignedUrls));
        }
        lines.push('');
      } else {
        lines.push(graphicSummaryToMarkdown(block.graphic).trim(), '');
      }
    }
  } else if (data.full_markdown) {
    lines.push(data.full_markdown, '');
  }
  return lines.join('\n').trim() + '\n';
}

/**
 * 将图文总结组件转换为 Markdown 列表
 * - columns：每个栏目一个四级标题 + 列表
 * - highlight / single_column：直接列表
 */
function escapeTableCell(value: unknown): string {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ');
}

function graphicComponentToMarkdown(component: GraphicComponent): string {
  const lines: string[] = [`### ${component.position_id}. ${component.title || '内容'}\n`];
  if (component.type === 'todos' && component.items && component.items.length > 0) {
    component.items.forEach((it) => {
      const mark = typeof it.done === 'boolean' ? (it.done ? '[x] ' : '[ ] ') : '';
      const owners = it.owners.length > 0 ? ` @${it.owners.join('、')}` : '';
      const deadline = it.deadline ? `（截止：${it.deadline}）` : '';
      lines.push(`- ${mark}${it.task}${owners}${deadline}`);
    });
    lines.push('');
    return lines.join('\n');
  }
  if (component.type === 'columns' && component.columns && component.columns.length > 0) {
    component.columns.forEach((col) => {
      if (col.sub_title) lines.push(`#### ${col.sub_title}\n`);
      col.items.forEach((item) => lines.push(`- ${item}`));
      lines.push('');
    });
    return lines.join('\n');
  }
  if (
    (component.type === 'timeline' ||
      component.type === 'outline' ||
      component.type === 'steps') &&
    component.nodes &&
    component.nodes.length > 0
  ) {
    component.nodes.forEach((node) => {
      const time = node.time ? `[${node.time}] ` : '';
      const desc = node.description ? ` — ${node.description}` : '';
      lines.push(`- ${time}${node.sub_title || '节点'}${desc}`);
    });
    lines.push('');
    return lines.join('\n');
  }
  if (component.type === 'metric_cards' && component.cards && component.cards.length > 0) {
    component.cards.forEach((card) => {
      const value = card.value !== undefined ? String(card.value) : '-';
      const unit = card.unit || '';
      const desc = card.description ? ` — ${card.description}` : '';
      lines.push(`- ${value}${unit}${desc}`);
    });
    lines.push('');
    return lines.join('\n');
  }
  if (
    component.type === 'table' &&
    component.tableColumns &&
    component.tableColumns.length > 0 &&
    component.rows &&
    component.rows.length > 0
  ) {
    const cols = component.tableColumns;
    lines.push(`| ${cols.map(escapeTableCell).join(' | ')} |`);
    lines.push(`| ${cols.map(() => '---').join(' | ')} |`);
    component.rows.forEach((row) => {
      lines.push(`| ${cols.map((col) => escapeTableCell(row[col])).join(' | ')} |`);
    });
    lines.push('');
    return lines.join('\n');
  }
  if (component.type === 'highlight') {
    if (component.paragraph) lines.push(`${component.paragraph}\n`);
    (component.bullets || []).forEach((item) => lines.push(`- ${item}`));
    (component.content || []).forEach((item) => lines.push(`- ${item}`));
    lines.push('');
    return lines.join('\n');
  }
  (component.content || []).forEach((item) => lines.push(`- ${item}`));
  lines.push('');
  return lines.join('\n');
}

/**
 * 将图文总结转换为 Markdown 格式
 */
export function graphicSummaryToMarkdown(data: GraphicTemplateSummaryData): string {
  const lines: string[] = [`# 🎨 ${data.summary_template_title || '图文总结'}\n`];
  if (data.theme) lines.push(`**主题**：${data.theme}\n`);
  if (data.description) lines.push(`**摘要**：${data.description}\n`);
  if (data.speaker) lines.push(`**发言人**：${data.speaker}\n`);
  if (data.components.length > 0) {
    data.components.forEach((component) => lines.push(graphicComponentToMarkdown(component)));
  } else if (data.raw_text) {
    lines.push(data.raw_text);
  }
  return lines.join('\n');
}

/**
 * 生成完整会议纪要的 Markdown 文本
 */
export function generateCompleteMinutesMarkdown(
  topicData?: TopicSummaryData,
  chapterData?: ChapterSummaryData,
  speakerData?: SpeakerSummaryData,
  todos?: TodoItemData[],
  officialTemplateData?: OfficialTemplateSummaryData,
  graphicData?: GraphicTemplateSummaryData
): string {
  const sections: string[] = [];

  // 官方模板纪要（新版 API，优先级最高）
  if (officialTemplateData && officialTemplateData.status === 2) {
    sections.push(officialTemplateSummaryToMarkdown(officialTemplateData));
  }

  // 图文总结（新版 API，紧随官方模板纪要）
  if (graphicData && graphicData.status === 2) {
    sections.push(graphicSummaryToMarkdown(graphicData));
  }

  // 主题纪要
  if (topicData && topicData.summary_status === 2) {
    sections.push(topicSummaryToMarkdown(topicData));
  }

  // 分章节纪要
  if (chapterData && chapterData.summary_status === 2) {
    sections.push(chapterSummaryToMarkdown(chapterData));
  }

  // 发言人观点
  if (speakerData && speakerData.summary_status === 2) {
    sections.push(speakerSummaryToMarkdown(speakerData));
  }

  // 待办事项
  if (todos && todos.length > 0) {
    sections.push(todosToMarkdown(todos));
  }

  // 如果没有任何内容
  if (sections.length === 0) {
    return '# 会议纪要\n\n暂无会议纪要数据';
  }

  return sections.join('\n\n---\n\n');
}
