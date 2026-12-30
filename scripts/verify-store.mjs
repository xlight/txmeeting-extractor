#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import os from 'os';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
}
function readJson(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }
function isChromeVersion(v) {
  return typeof v === 'string' && /^\d+(\.\d+){0,3}$/.test(v) && v.split('.').every((n) => Number(n) >= 0 && Number(n) <= 65535);
}
const pkg = readJson(path.join(root, 'package.json'));
const srcManifest = readJson(path.join(root, 'src/manifest.json'));
const distManifestPath = path.join(root, 'dist/manifest.json');
const distManifest = fs.existsSync(distManifestPath) ? readJson(distManifestPath) : null;

// 1. 版本一致性/合法性
const version = pkg.version;
check('package.json version 合法', isChromeVersion(version), String(version));
check('src/manifest.json 与 package.json 版本一致', srcManifest.version === version, `${srcManifest.version} vs ${version}`);
if (distManifest) {
  check('dist/manifest.json version 合法且与包版本一致', isChromeVersion(distManifest.version) && distManifest.version === version, String(distManifest.version));
} else {
  check('dist/manifest.json 存在', false, '请先运行 pnpm run build');
}
const zipPath = path.join(root, 'release', `txmeeting-info-extractor-v${version}.zip`);
if (fs.existsSync(zipPath)) {
  try {
    const zipManifest = JSON.parse(execFileSync('unzip', ['-p', zipPath, 'manifest.json'], { encoding: 'utf8' }));
    check('ZIP 内 manifest version 合法且与包版本一致', isChromeVersion(zipManifest.version) && zipManifest.version === version, String(zipManifest.version));
  } catch (e) {
    check('读取 ZIP 内 manifest', false, e.message);
  }
} else {
  check('发布 ZIP 存在', false, zipPath);
}

// 2. 权限最小化
const manifest = distManifest || srcManifest;
check('permissions 仅 storage', JSON.stringify(manifest.permissions) === JSON.stringify(['storage']), JSON.stringify(manifest.permissions));
check('host_permissions 仅 meeting.tencent.com', JSON.stringify(manifest.host_permissions) === JSON.stringify(['https://meeting.tencent.com/*']), JSON.stringify(manifest.host_permissions));

// 3. HTML / CSP 无远程代码与不安全指令
const htmlFiles = [];
function walkHtml(dir) {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    const st = fs.statSync(p);
    if (st.isDirectory()) walkHtml(p); else if (f.endsWith('.html')) htmlFiles.push(p);
  }
}
walkHtml(path.join(root, 'dist'));
let htmlBad = [];
for (const f of htmlFiles) {
  const html = fs.readFileSync(f, 'utf8');
  const re = /<(?:script|link)\b[^>]*(?:src|href)\s*=\s*["']\s*(https?:)?\/\/[^"']+/gi;
  const m = html.match(re);
  if (m) htmlBad.push(`${path.relative(root, f)}: ${m[0].slice(0, 80)}`);
}
check('产物 HTML 无远程 script/link', htmlBad.length === 0, htmlBad.join('; '));
const csp = manifest.content_security_policy?.extension_pages || '';
const cspBad = /unsafe-eval|unsafe-inline|https?:\/\//.test(csp);
check('CSP 无远程源与 unsafe-eval/unsafe-inline', csp.length > 0 && !cspBad, csp);

// 4. 运行时源码域名白名单
const blockedHosts = new Set();
const injectedPath = path.join(root, 'src/content/injected.ts');
if (fs.existsSync(injectedPath)) {
  const inj = fs.readFileSync(injectedPath, 'utf8');
  const arr = inj.match(/BLOCKED_URL_PREFIXES\s*=\s*\[([\s\S]*?)\]/);
  if (arr) {
    for (const u of arr[1].matchAll(/https?:\/\/([^\/'"`\s]+)/g)) blockedHosts.add(u[1].toLowerCase());
  }
}
function allowedHost(host, file) {
  const h = host.toLowerCase();
  if (h === 'meeting.tencent.com' || h.endsWith('.meeting.tencent.com')) return true;
  if (file.endsWith('src/content/injected.ts') && blockedHosts.has(h)) return true;
  return false;
}
const violations = [];
function walkSource(dir) {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      if (f === '__tests__') continue;
      walkSource(p);
    } else if (/\.(ts|tsx|js|mjs)$/.test(f) && !/\.test\./.test(f)) {
      const text = fs.readFileSync(p, 'utf8');
      const urlRegex = /(?:https?|wss?):\/\/([^\s"'`<>)]+)/g;
      for (const m of text.matchAll(urlRegex)) {
        const host = m[1].split('/')[0].split(':')[0];
        if (!allowedHost(host, p)) violations.push(`${path.relative(root, p)}: ${host}`);
      }
      // 协议相对 URL（仅匹配字符串字面量，避免把注释/正则里的 // 当作 URL）
      const protoRel = /["'`]\s*\/\/([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})(?=\/|["'`])/g;
      for (const m of text.matchAll(protoRel)) {
        const host = m[1];
        if (!allowedHost(host, p)) violations.push(`${path.relative(root, p)}: //${host}`);
      }
    }
  }
}
walkSource(path.join(root, 'src'));
check('运行时源码域名白名单', violations.length === 0, violations.slice(0, 5).join('; '));

// 5. 图标
for (const size of [16, 48, 128]) {
  check(`dist 图标 icon-${size}.png 存在`, fs.existsSync(path.join(root, `dist/icons/icon-${size}.png`)));
}

// 6. 商店 manifest 变体：基础无 update_url，360 变体有 360 update_url
const baseHasUpdateUrl = Object.prototype.hasOwnProperty.call(srcManifest, 'update_url');
check('基础 src/manifest.json 不含 update_url', !baseHasUpdateUrl);
const variantPath = path.join(root, 'release/360-dist/manifest.json');
const expectedUpdateUrl = 'http://upext.chrome.360.cn/intf.php?method=ExtUpdate.query';
if (fs.existsSync(variantPath)) {
  const variant = readJson(variantPath);
  check('360 变体 manifest 含 360 update_url', variant.update_url === expectedUpdateUrl, String(variant.update_url));
} else {
  check('360 变体 manifest 存在', false, variantPath);
}

// 7. CRX3 头解析并校验其中 manifest
function readCrxManifest(crxPath) {
  const buf = fs.readFileSync(crxPath);
  if (buf.length < 12 || buf.toString('ascii', 0, 4) !== 'Cr24') throw new Error('缺少 Cr24 头');
  const version = buf.readUInt32LE(4);
  if (version !== 3) throw new Error(`不支持的 CRX 版本: ${version}`);
  const headerLen = buf.readUInt32LE(8);
  const start = 12 + headerLen;
  if (!Number.isFinite(headerLen) || start >= buf.length) throw new Error('CRX 头长度无效');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txmeeting-crx-'));
  const zipPath = path.join(tmpDir, 'extension.zip');
  try {
    fs.writeFileSync(zipPath, buf.subarray(start));
    return JSON.parse(execFileSync('unzip', ['-p', zipPath, 'manifest.json'], { encoding: 'utf8' }));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
const crxPath = path.join(root, 'release/txmeeting.crx');
if (fs.existsSync(crxPath)) {
  try {
    const crxManifest = readCrxManifest(crxPath);
    check('CRX 内 manifest version 与包版本一致', crxManifest.version === version, String(crxManifest.version));
    check('CRX 内 manifest 含 360 update_url', crxManifest.update_url === expectedUpdateUrl, String(crxManifest.update_url));
  } catch (e) {
    check('解析 CRX3 并读取 manifest', false, e.message);
  }
} else {
  check('360 CRX 存在', false, crxPath);
}

// 8. i18n 消息键完整性与 description 长度
const manifestText = JSON.stringify(distManifest || srcManifest);
const msgKeys = [...new Set([...manifestText.matchAll(/__MSG_([A-Za-z0-9_]+)__/g)].map((m) => m[1]))];
const localeFiles = ['zh_CN', 'en'];
let i18nOk = msgKeys.length > 0;
let i18nDetail = '';
for (const locale of localeFiles) {
  const lp = path.join(root, 'dist/_locales', locale, 'messages.json');
  if (!fs.existsSync(lp)) { i18nOk = false; i18nDetail += `缺少 ${locale}/messages.json; `; continue; }
  const messages = readJson(lp);
  for (const key of msgKeys) {
    const msg = messages[key]?.message;
    if (typeof msg !== 'string' || !msg.trim()) { i18nOk = false; i18nDetail += `${locale} 缺少/空消息 ${key}; `; }
    if (key === 'extensionDescription' && typeof msg === 'string' && msg.length > 132) { i18nOk = false; i18nDetail += `${locale} description 超 132 字符 (${msg.length}); `; }
  }
}
check('manifest __MSG_ 键在 zh_CN/en messages.json 均存在且非空（description ≤132）', i18nOk, i18nDetail.trim());

// 9. 商店截图规格（仅规范命名，raw/fullbleed 不参与）
function pngDimensions(p) {
  const b = fs.readFileSync(p);
  if (b.length < 24 || b.toString('ascii', 1, 4) !== 'PNG') throw new Error('不是 PNG');
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}
for (let i = 1; i <= 4; i++) {
  const name = `${String(i).padStart(2, '0')}`;
  for (const [prefix, w, h] of [['1280x800', 1280, 800], ['560x350', 560, 350]]) {
    const fp = path.join(root, 'assets/screenshots', `${prefix}-${name}.png`);
    if (!fs.existsSync(fp)) { check(`截图 ${prefix}-${name}.png 存在`, false, fp); continue; }
    try { const d = pngDimensions(fp); check(`截图 ${prefix}-${name}.png 尺寸 ${w}x${h}`, d.width === w && d.height === h, `${d.width}x${d.height}`); } catch (e) { check(`截图 ${prefix}-${name}.png 可读取`, false, e.message); }
  }
}

// 10. 360 外层提交包
const outerZip = path.join(root, 'release', `txmeeting-360-v${version}.zip`);
if (fs.existsSync(outerZip)) {
  try {
    const list = execFileSync('unzip', ['-l', outerZip], { encoding: 'utf8' });
    const needed = ['txmeeting.crx', '功能说明.txt', 'icon-48.png'];
    for (const f of needed) check(`360 外层包含 ${f}`, list.includes(f));
    for (let i = 1; i <= 4; i++) check(`360 外层包含 screenshots/560x350-${String(i).padStart(2, '0')}.png`, list.includes(`screenshots/560x350-${String(i).padStart(2, '0')}.png`));
    check('360 外层不含源码/docs', !/\b(src|docs|node_modules)\//.test(list));
    const crxBuf = execFileSync('unzip', ['-p', outerZip, 'txmeeting.crx']);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txmeeting-360-'));
    const crxPath = path.join(tmpDir, 'txmeeting.crx');
    try {
      fs.writeFileSync(crxPath, crxBuf);
      const m = readCrxManifest(crxPath);
      check('360 外层 CRX manifest 版本与 360 update_url 正确', m.version === version && m.update_url === expectedUpdateUrl, `${m.version} / ${m.update_url}`);
    } finally { fs.rmSync(tmpDir, { recursive: true, force: true }); }
  } catch (e) { check('校验 360 外层提交包', false, e.message); }
} else {
  check('360 外层提交包存在', false, outerZip);
}

const failed = results.filter((r) => !r.ok);
console.log('');
console.log(failed.length === 0 ? `✅ 基础商店校验通过 (${results.length} checks)` : `❌ ${failed.length}/${results.length} 项失败`);
if (failed.length > 0) process.exitCode = 1;
