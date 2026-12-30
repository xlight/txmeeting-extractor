/**
 * 智能总结保序块（运行时派生，不持久化）
 * 由 official_template_summary.summary_infos[]（content + replaces）派生
 */

import {
  OfficialTemplateSummaryData,
  SummaryImage,
  SummaryInfoBlock,
} from '../../types/meeting';
import {
  parseEmbeddedGraphic,
  parseGraphicContent,
} from '../../utils/extractor';

/**
 * 按 summary_infos 原始顺序派生保序块
 * 规则：同一 summary_info 内先 content（非空）后 replaces[]：
 * - loadingImage：每个 replace 输出一个 images 块（包含该 replace 下所有 http(s) 图片）
 * - loadingGraphic：每个 multimedia 输出一个块（可解析→graphic；非法 JSON 且 desc 非空→markdown；desc 空→跳过）
 */
export function buildSummaryBlocks(
  data: OfficialTemplateSummaryData | null | undefined
): SummaryInfoBlock[] {
  if (!data || !Array.isArray(data.summary_infos)) return [];
  const blocks: SummaryInfoBlock[] = [];
  for (const info of data.summary_infos) {
    const summaryId = info.summary_id || '';
    if (info.content && info.content.trim() !== '') {
      blocks.push({
        kind: 'markdown',
        key: summaryId,
        content: info.content,
      });
    }
    const replaces = Array.isArray(info.replaces) ? info.replaces : [];
    replaces.forEach((replace, replaceIndex) => {
      if (replace.display === 'loadingImage') {
        const images: SummaryImage[] = (replace.multimedias || [])
          .filter((m) => typeof m.url === 'string' && m.url.trim() !== '')
          .map((m) => ({
            id: m.id,
            url: (m.url as string).trim(),
            desc: m.desc,
            width: m.width,
            height: m.height,
          }));
        if (images.length > 0) {
          blocks.push({
            kind: 'images',
            key: `${summaryId}-r${replaceIndex}`,
            images,
          });
        }
        return;
      }
      if (replace.display === 'loadingGraphic') {
        (replace.multimedias || []).forEach((multimedia, mediaIndex) => {
          const key = `${summaryId}-r${replaceIndex}-m${mediaIndex}`;
          const embedded = parseEmbeddedGraphic(data, multimedia);
          if (embedded) {
            blocks.push({
              kind: 'graphic',
              key,
              desc: multimedia.desc,
              graphic: embedded,
            });
            return;
          }
          // 内容非法或不可解析：desc 非空则生成 desc 文本块，否则跳过
          const content = typeof multimedia.content === 'string' ? multimedia.content : '';
          const parsed = parseGraphicContent(content);
          if (parsed.components.length === 0) {
            const desc = typeof multimedia.desc === 'string' ? multimedia.desc.trim() : '';
            if (desc) {
              blocks.push({ kind: 'markdown', key, content: desc });
            }
          }
        });
      }
    });
  }
  return blocks;
}
