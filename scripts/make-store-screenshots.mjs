#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'assets/screenshots');
const rawDir = path.join(dir, 'raw');
const sources = ['01-overview.png', '02-chapters.png', '03-graphic-summary.png', '04-transcript.png'];
const missing = sources.filter((f) => !fs.existsSync(path.join(rawDir, f)));
if (missing.length) {
  console.error('缺少原始截图，请先用 CUA 截取真实 popup 并保存到 assets/screenshots/raw/：');
  for (const f of missing) console.error('  - ' + f);
  process.exit(1);
}

const cartoonSvg = (extra = '') => Buffer.from(`
<svg width="1280" height="800" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#e8f4ff"/>
      <stop offset="1" stop-color="#fff3e0"/>
    </linearGradient>
  </defs>
  <rect width="1280" height="800" fill="url(#g)"/>
  <circle cx="90" cy="100" r="60" fill="#ffd54f" opacity=".55"/>
  <circle cx="1170" cy="120" r="80" fill="#81d4fa" opacity=".45"/>
  <circle cx="120" cy="700" r="90" fill="#a5d6a7" opacity=".5"/>
  <circle cx="1180" cy="690" r="55" fill="#f48fb1" opacity=".45"/>
  <rect x="322" y="0" width="636" height="800" rx="26" fill="#ffffff" stroke="#ff8a65" stroke-width="8"/>
  <text x="70" y="300" font-family="Arial, sans-serif" font-size="28" fill="#455a64">真实界面</text>
  <text x="70" y="345" font-family="Arial, sans-serif" font-size="28" fill="#455a64">演示会议</text>
  <text x="1070" y="390" font-family="Arial, sans-serif" font-size="26" fill="#455a64">一键导出</text>
  <text x="1070" y="430" font-family="Arial, sans-serif" font-size="26" fill="#455a64">Markdown</text>
  <g transform="translate(1000 560) scale(1.4)" fill="#ffb74d"><polygon points="0,-22 6,-7 22,-7 10,3 14,19 0,10 -14,19 -10,3 -22,-7 -6,-7"/></g>
  <g transform="translate(172 470) scale(1.1)" fill="#4fc3f7"><polygon points="0,-22 6,-7 22,-7 10,3 14,19 0,10 -14,19 -10,3 -22,-7 -6,-7"/></g>
  ${extra}
</svg>`);
const plainSvg = Buffer.from('<svg width="1280" height="800" xmlns="http://www.w3.org/2000/svg"><rect width="1280" height="800" fill="#f5f7fa"/></svg>');

for (let i = 0; i < sources.length; i++) {
  const num = String(i + 1).padStart(2, '0');
  const raw = path.join(rawDir, sources[i]);
  const shot = await sharp(raw).resize({ height: 800, fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } }).png().toBuffer();
  const meta = await sharp(shot).metadata();
  const left = Math.round((1280 - (meta.width || 600)) / 2);
  const cartoon = await sharp(cartoonSvg()).composite([{ input: shot, left, top: 0 }]).png().toBuffer();
  await sharp(cartoon).toFile(path.join(dir, `1280x800-${num}.png`));
  const full = await sharp(plainSvg).composite([{ input: shot, left, top: 0 }]).png().toBuffer();
  await sharp(full).toFile(path.join(dir, `fullbleed-1280x800-${num}.png`));
  await sharp(cartoon).resize(560, 350).png().toFile(path.join(dir, `560x350-${num}.png`));
  console.log(`✓ ${sources[i]} -> 1280x800-${num}.png / fullbleed-1280x800-${num}.png / 560x350-${num}.png`);
}