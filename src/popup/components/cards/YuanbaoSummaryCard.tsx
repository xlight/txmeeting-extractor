/**
 * YuanbaoSummaryCard 组件 - 元宝纪要卡片
 * 2026-12 版接口中元宝纪要为 Markdown 载荷（model_version=2），统一用 MarkdownSummaryCard 渲染
 * 兼容旧缓存：无 summary 字段时由 begin_summary/sub_points 回退生成 Markdown
 */

import React, { useMemo } from 'react';
import { YuanbaoSummaryData } from '../../../types/meeting';
import { legacySummaryToMarkdown } from '../../../utils/extractor';
import { MarkdownSummaryCard } from './MarkdownSummaryCard';
import { sanitizeHtml } from '../../utils/sanitize';

interface YuanbaoSummaryCardProps {
  data: YuanbaoSummaryData;
  onCopy?: () => void;
}

export const YuanbaoSummaryCard = React.memo<YuanbaoSummaryCardProps>(
  ({ data, onCopy }) => {
    const markdown = useMemo(() => {
      if (data.summary && data.summary.trim()) return data.summary;
      const legacy = data as unknown as Record<string, unknown>;
      return legacySummaryToMarkdown(legacy as Parameters<typeof legacySummaryToMarkdown>[0]);
    }, [data]);

    return (
      <MarkdownSummaryCard
        title="💰 元宝纪要"
        badge={data.model_version ? `v${data.model_version}` : undefined}
        markdown={markdown}
        generating={data.summary_status !== 2}
        emptyText="暂无元宝纪要内容"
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

YuanbaoSummaryCard.displayName = 'YuanbaoSummaryCard';

