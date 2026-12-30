/**
 * GraphicSummaryCard 组件 - 图文总结卡片
 * 渲染 query-summary-and-note 的 graphic_template_summary（结构化 JSON）
 * 不还原官方的 color/icon 视觉样式，仅按分组列表结构化展示（Non-Goal）
 */

import React, { useCallback, useMemo } from 'react';
import { GraphicTemplateSummaryData } from '../../../types/meeting';
import { graphicSummaryToMarkdown } from '../../utils/markdown';
import { GraphicSummaryBody } from './GraphicSummaryBody';
import styles from './Card.module.css';

interface GraphicSummaryCardProps {
  data: GraphicTemplateSummaryData;
  onCopy?: () => void;
}

export const GraphicSummaryCard = React.memo<GraphicSummaryCardProps>(
  ({ data, onCopy }) => {
    const markdown = useMemo(() => graphicSummaryToMarkdown(data), [data]);

    const handleCopy = useCallback(async () => {
      try {
        await navigator.clipboard.writeText(markdown);
        onCopy?.();
      } catch (error) {
        console.error('[GraphicSummaryCard] 复制失败:', error);
      }
    }, [markdown, onCopy]);

    return (
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>
            🎨 {data.summary_template_title || '图文总结'}
          </h2>
          <button
            className={styles.copyButton}
            onClick={handleCopy}
            aria-label="复制图文总结"
          >
            📋 复制
          </button>
        </div>

        <div className={styles.cardContent}>
          <GraphicSummaryBody data={data} />
        </div>
      </div>
    );
  }
);

GraphicSummaryCard.displayName = 'GraphicSummaryCard';
