/**
 * MarkdownSummaryCard 组件 - 以 Markdown 渲染的 AI 纪要卡片
 * 用于 2026-12 版接口中以 Markdown 载荷返回的纪要（模板纪要、元宝纪要）
 *
 * 安全模型：react-markdown v10 默认转义/忽略 raw HTML，默认 urlTransform 过滤危险协议，
 * 不引入 rehype-raw、不覆盖 urlTransform（见 OpenSpec change sync-with-official-2026-12 决策 8）
 */

import React, { useCallback, useMemo } from 'react';
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from './Card.module.css';

interface MarkdownSummaryCardProps {
  /** 卡片标题（含 emoji） */
  title: string;
  /** Markdown 正文 */
  markdown: string;
  /** 空状态文案 */
  emptyText?: string;
  /** 右上角徽标（如模板名/版本） */
  badge?: string;
  /** 状态非成功时显示生成中 */
  generating?: boolean;
  /**
   * 自定义纪要 HTML（可选）
   * 注意：调用方 MUST 先经 sanitizeHtml 消毒再传入；本组件不再二次消毒
   */
  sanitizedCustomSummaryHtml?: string;
  onCopy?: (markdown: string) => void;
}

export const MarkdownSummaryCard = React.memo<MarkdownSummaryCardProps>(
  ({ title, markdown, emptyText, badge, generating, sanitizedCustomSummaryHtml, onCopy }) => {
    const sanitizedHtml = useMemo(
      () => (sanitizedCustomSummaryHtml ? sanitizedCustomSummaryHtml : ''),
      [sanitizedCustomSummaryHtml]
    );

    const handleCopy = useCallback(async () => {
      try {
        await navigator.clipboard.writeText(markdown);
        onCopy?.(markdown);
      } catch (error) {
        console.error('[MarkdownSummaryCard] 复制失败:', error);
      }
    }, [markdown, onCopy]);

    const body = useMemo(() => {
      if (generating) {
        return (
          <div className={styles.emptyState} role="status">
            纪要生成中，请稍后刷新...
          </div>
        );
      }
      if (!markdown || !markdown.trim()) {
        return (
          <div className={styles.emptyState} role="status">
            {emptyText || '暂无内容'}
          </div>
        );
      }
      return <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>;
    }, [generating, markdown, emptyText]);

    return (
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>
            {title}
            {badge ? <span className={styles.versionBadge}>{badge}</span> : null}
          </h2>
          {markdown && markdown.trim() ? (
            <button
              className={styles.copyButton}
              onClick={handleCopy}
              aria-label={`复制${title}`}
            >
              📋 复制
            </button>
          ) : null}
        </div>

        <div className={styles.cardContent}>
          {sanitizedHtml ? (
            <div
              className={styles.htmlContent}
              dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
            />
          ) : null}
          <div className={styles.markdownContent}>{body}</div>
        </div>
      </div>
    );
  }
);

MarkdownSummaryCard.displayName = 'MarkdownSummaryCard';
