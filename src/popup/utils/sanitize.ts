/**
 * HTML 消毒工具
 * 用于渲染 API 返回的 custom_summary（HTML 字符串）
 *
 * 设计（OpenSpec change sync-with-official-2026-12 决策 7）：
 * - 零依赖，基于正则白名单：先整体移除危险标签（含内容），再把所有非白名单标签转义为文本，
 *   最后剥离白名单标签上的全部属性（仅 a[href] 按 http(s)/mailto/# 白名单保留）
 * - 不依赖 DOMParser，Node/Jest 与浏览器行为一致
 */

/** 允许的标签白名单（仅排版用途） */
const ALLOWED_TAGS = new Set([
  'p', 'br', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'strong', 'b', 'em', 'i', 'span', 'a', 'div', 'hr', 'blockquote',
]);

/** 必须整体移除（含内容）的危险标签 */
const DANGEROUS_TAG_RE = /<(script|style|iframe|object|embed|svg|math|form|noscript|template|applet)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;

/** 危险的空标签（无闭合） */
const DANGEROUS_VOID_RE = /<(?:script|style|iframe|object|embed|svg|math|form|input|button|textarea|select|link|meta|base|applet|canvas|audio|video|source|img)\b[^>]*\/?>/gi;

/** HTML 注释 / 条件注释 */
const COMMENT_RE = /<!--[\s\S]*?-->/g;

/** 判断 a[href] 是否为安全协议 */
function isSafeHref(value: string): boolean {
  const v = value.trim().toLowerCase();
  return (
    v === '' ||
    v.startsWith('http://') ||
    v.startsWith('https://') ||
    v.startsWith('mailto:') ||
    v.startsWith('#')
  );
}

/** 处理白名单开标签：剥离全部属性，a 标签按协议白名单保留 href 并强制 rel */
function sanitizeOpenTag(tag: string, attrs: string): string {
  if (tag !== 'a') return `<${tag}>`;
  const hrefMatch = attrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  const href = hrefMatch ? (hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '') : '';
  if (!href || !isSafeHref(href)) return '<a>';
  const escaped = href.replace(/"/g, '&quot;');
  return `<a href="${escaped}" rel="noopener noreferrer" target="_blank">`;
}

/**
 * 消毒 HTML 字符串
 * @param html - 来自 API 的原始 HTML
 * @returns 仅含白名单标签与安全属性的 HTML；输入无效时返回空字符串
 */
export function sanitizeHtml(html: string | null | undefined): string {
  if (!html || typeof html !== 'string' || !html.trim()) return '';

  let s = html;
  // 1. 移除注释与危险标签（含内容）
  s = s.replace(COMMENT_RE, '');
  s = s.replace(DANGEROUS_TAG_RE, '');
  s = s.replace(DANGEROUS_VOID_RE, '');

  // 2. 逐个处理剩余标签：白名单开/闭标签剥离属性，其余标签转义为文本
  s = s.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g, (_m, slash: string, rawTag: string, attrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      // 非白名单标签：转义为可见文本（防止内容丢失，也不产生任何 DOM 节点）
      return `&lt;${slash}${rawTag}&gt;`;
    }
    if (slash === '/') return `</${tag}>`;
    return sanitizeOpenTag(tag, attrs);
  });

  // 3. 残留的裸 <（非标签形态）转义，避免浏览器误解析
  s = s.replace(/<(?![a-zA-Z/!])/g, '&lt;');

  return s.trim();
}