/**
 * OfficialTemplateSummaryCard 组件 - 官方模板纪要卡片
 * 优先按运行时派生的 blocks 保序渲染（正文 Markdown、图片网格、内嵌图文总结）
 */

import React, { useCallback, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { OfficialTemplateSummaryData } from '../../../types/meeting';
import { buildSummaryBlocks } from '../../utils/summary-blocks';
import { officialTemplateSummaryToMarkdown } from '../../utils/markdown';
import { GraphicSummaryBody } from './GraphicSummaryBody';
import styles from './Card.module.css';

interface OfficialTemplateSummaryCardProps {
  data: OfficialTemplateSummaryData;
  onCopy?: () => void;
}

export const OfficialTemplateSummaryCard =
  React.memo<OfficialTemplateSummaryCardProps>(({ data, onCopy }) => {
    const blocks = useMemo(() => buildSummaryBlocks(data), [data]);

    // 复制处理函数（按 blocks 保序生成 Markdown）
    const handleCopy = useCallback(async () => {
      try {
        await navigator.clipboard.writeText(officialTemplateSummaryToMarkdown(data));
        onCopy?.();
      } catch (error) {
        console.error('[OfficialTemplateSummaryCard] 复制失败:', error);
      }
    }, [data, onCopy]);

    if (data.status !== 2) {
      return (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>
              📝 {data.summary_template_title || '智能总结'}
            </h2>
          </div>
          <div className={styles.cardContent}>
            <div className={styles.emptyState} role="status">
              纪要生成中，请稍后刷新...
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>
            📝 {data.summary_template_title || '智能总结'}
            <span className={styles.versionBadge}>v{data.status}</span>
          </h2>
          <button
            className={styles.copyButton}
            onClick={handleCopy}
            aria-label="复制纪要"
          >
            📋 复制
          </button>
        </div>

        <div className={styles.cardContent}>
          {blocks.length > 0 ? (
            blocks.map((block) => {
              if (block.kind === 'markdown') {
                return (
                  <div key={block.key} className={styles.markdownContent}>
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{block.content}</ReactMarkdown>
                  </div>
                );
              }
              if (block.kind === 'images') {
                return (
                  <div key={block.key} className={styles.imagesGrid}>
                    {block.images
                      .filter((image) => /^https?:\/\//i.test(image.url))
                      .map((image, imageIndex) => (
                      <figure key={`${block.key}-img-${imageIndex}`} className={styles.imageItem}>
                        <img
                          src={image.url}
                          alt={image.desc || '图片'}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                        <figcaption className={styles.imageCaption}>
                          {image.desc || '图片'}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                );
              }
              // graphic
              return (
                <div key={block.key} className={styles.section}>
                  <GraphicSummaryBody data={block.graphic} />
                </div>
              );
            })
          ) : (
            <div className={styles.markdownContent}>
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{data.full_markdown}</ReactMarkdown>
            </div>
          )}
        </div>
      </div>
    );
  });

OfficialTemplateSummaryCard.displayName = 'OfficialTemplateSummaryCard';
