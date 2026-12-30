/**
 * GraphicSummaryBody 组件 - 图文总结主体（无卡片外壳）
 * 渲染主题/摘要/发言人与全部 9 种块：highlight / columns / single_column /
 * todos / timeline / outline / steps / metric_cards / table
 */

import React from 'react';
import { GraphicTemplateSummaryData, GraphicComponent } from '../../../types/meeting';
import styles from './Card.module.css';

interface GraphicSummaryBodyProps {
  data: GraphicTemplateSummaryData;
}

/** 字符串数组列表 */
function StringList({ items, keyPrefix }: { items: string[]; keyPrefix: string }) {
  if (!items || items.length === 0) return null;
  return (
    <ul className={styles.pointContent}>
      {items.map((item, index) => (
        <li key={`${keyPrefix}-item-${index}`}>{item}</li>
      ))}
    </ul>
  );
}

/** 渲染单个组件块 */
function ComponentBlock({ component }: { component: GraphicComponent }) {
  const baseKey = `${component.position_id}-${component.type}`;

  if (component.type === 'todos' && component.items && component.items.length > 0) {
    return (
      <ul className={styles.pointContent}>
        {component.items.map((it, index) => (
          <li key={`${baseKey}-todo-${index}`}>
            {it.done ? '✅ ' : ''}
            {it.task}
            {it.owners.length > 0 ? (
              <span className={styles.todoMeta}>　@{it.owners.join('、')}</span>
            ) : null}
            {it.deadline ? (
              <span className={styles.todoMeta}>　截止：{it.deadline}</span>
            ) : null}
          </li>
        ))}
      </ul>
    );
  }

  if (component.type === 'columns' && component.columns && component.columns.length > 0) {
    return (
      <div className={styles.columnsGrid}>
        {component.columns.map((col, colIndex) => (
          <div key={`${baseKey}-col-${colIndex}-${col.sub_title || ''}`} className={styles.columnItem}>
            {col.sub_title ? (
              <h5 className={styles.columnTitle}>{col.sub_title}</h5>
            ) : null}
            <StringList items={col.items} keyPrefix={`${baseKey}-col-${colIndex}`} />
          </div>
        ))}
      </div>
    );
  }

  if (
    (component.type === 'timeline' ||
      component.type === 'outline' ||
      component.type === 'steps') &&
    component.nodes &&
    component.nodes.length > 0
  ) {
    return (
      <div className={styles.nodesList}>
        {component.nodes.map((node, index) => (
          <div key={`${baseKey}-node-${index}`} className={styles.nodeItem}>
            {node.time ? <span className={styles.nodeTime}>{node.time}</span> : null}
            {node.sub_title ? <span className={styles.nodeTitle}>{node.sub_title}</span> : null}
            {node.description ? <p className={styles.nodeDesc}>{node.description}</p> : null}
          </div>
        ))}
      </div>
    );
  }

  if (component.type === 'metric_cards' && component.cards && component.cards.length > 0) {
    return (
      <div className={styles.metricGrid}>
        {component.cards.map((card, index) => (
          <div key={`${baseKey}-card-${index}`} className={styles.metricCard}>
            <div className={styles.metricValue}>
              {card.value !== undefined ? card.value : '-'}
              {card.unit ? <span className={styles.metricUnit}>{card.unit}</span> : null}
            </div>
            {card.description ? <div className={styles.metricDesc}>{card.description}</div> : null}
          </div>
        ))}
      </div>
    );
  }

  if (
    component.type === 'table' &&
    component.tableColumns &&
    component.tableColumns.length > 0 &&
    component.rows &&
    component.rows.length > 0
  ) {
    return (
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              {component.tableColumns.map((col, index) => (
                <th key={`${baseKey}-th-${index}`} className={styles.tableCell}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {component.rows.map((row, rowIndex) => (
              <tr key={`${baseKey}-row-${rowIndex}`}>
                {component.tableColumns!.map((col, colIndex) => (
                  <td key={`${baseKey}-td-${rowIndex}-${colIndex}`} className={styles.tableCell}>
                    {row[col] ?? ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (component.type === 'highlight') {
    return (
      <div>
        {component.paragraph ? <p className={styles.sectionText}>{component.paragraph}</p> : null}
        <StringList items={component.bullets || []} keyPrefix={`${baseKey}-bullet`} />
        <StringList items={component.content || []} keyPrefix={`${baseKey}-content`} />
      </div>
    );
  }

  // single_column 及无专属渲染的兜底：content 数组
  return <StringList items={component.content || []} keyPrefix={`${baseKey}-content`} />;
}

export const GraphicSummaryBody = React.memo<GraphicSummaryBodyProps>(({ data }) => {
  return (
    <div>
      {data.theme ? (
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>主题</h3>
          <p className={styles.sectionText}>{data.theme}</p>
        </div>
      ) : null}
      {data.description ? (
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>摘要</h3>
          <p className={styles.sectionText}>{data.description}</p>
        </div>
      ) : null}
      {data.speaker ? (
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>发言人</h3>
          <p className={styles.sectionText}>{data.speaker}</p>
        </div>
      ) : null}

      {data.components.length > 0 ? (
        data.components.map((component) => (
          <div
            key={`${component.position_id}-${component.type}-${component.title}`}
            className={styles.section}
          >
            <h3 className={styles.sectionTitle}>{component.title || '内容'}</h3>
            <ComponentBlock component={component} />
          </div>
        ))
      ) : data.raw_text ? (
        <div className={styles.section}>
          <p className={styles.sectionText}>{data.raw_text}</p>
        </div>
      ) : (
        <div className={styles.emptyState} role="status">
          暂无图文总结内容
        </div>
      )}
    </div>
  );
});

GraphicSummaryBody.displayName = 'GraphicSummaryBody';
