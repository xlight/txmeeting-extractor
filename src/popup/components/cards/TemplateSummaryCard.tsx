/**
 * TemplateSummaryCard 组件 - 模板纪要卡片
 * 2026-12 版接口中模板纪要为 Markdown 载荷，统一用 MarkdownSummaryCard 渲染
 * 兼容旧缓存：无 summary 字段时由 begin_summary/sub_points 回退生成 Markdown
 */

import React, { useMemo } from 'react';
import { TemplateSummaryData } from '../../../types/meeting';
import { legacySummaryToMarkdown } from '../../../utils/extractor';
import { MarkdownSummaryCard } from './MarkdownSummaryCard';
import { sanitizeHtml } from '../../utils/sanitize';

interface TemplateSummaryCardProps {
  data: TemplateSummaryData;
  onCopy?: () => void;
}

export const TemplateSummaryCard = React.memo<TemplateSummaryCardProps>(
  ({ data, onCopy }) => {
    // 旧缓存（2026-12 前）为 begin_summary/sub_points 结构且无 summary 字段，回退转换
    const markdown = useMemo(() => {
      if (data.summary && data.summary.trim()) return data.summary;
      const legacy = data as unknown as Record<string, unknown>;
      return legacySummaryToMarkdown(legacy as Parameters<typeof legacySummaryToMarkdown>[0]);
    }, [data]);

    return (
      <MarkdownSummaryCard
        title="📝 模板纪要"
        badge={data.summary_template_title || undefined}
        markdown={markdown}
        generating={data.summary_status !== 2}
        emptyText="暂无模板纪要内容"
        sanitizedCustomSummaryHtml={
          data.custom_summary && data.custom_summary.trim()
            ? sanitizeHtml(data.custom_summary)
            : undefined
        }
        onCopy={onCopy}
      />
    );
  }
);

TemplateSummaryCard.displayName = 'TemplateSummaryCard';

