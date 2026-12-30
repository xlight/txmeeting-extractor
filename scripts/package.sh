#!/bin/bash
set -euo pipefail

# 打包浏览器扩展发布物。
# 版本唯一来源：package.json；src/manifest.json 必须与其一致。

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

if [ ! -d "dist" ]; then
  echo "❌ dist目录不存在，请先运行 pnpm run build"
  exit 1
fi

VERSION="$(node -p "require('./package.json').version")"
MANIFEST_VERSION="$(node -p "require('./src/manifest.json').version")"

node - "$VERSION" "$MANIFEST_VERSION" <<'NODE'
const version = process.argv[2];
const manifest = process.argv[3];
const isChromeVersion = (v) => /^\d+(\.\d+){0,3}$/.test(v) && v.split('.').every((n) => Number(n) >= 0 && Number(n) <= 65535);
if (!isChromeVersion(version)) {
  console.error(`❌ package.json version 不是合法的 Chrome 版本: ${version}`);
  process.exit(1);
}
if (version !== manifest) {
  console.error(`❌ package.json version (${version}) 与 src/manifest.json (${manifest}) 不一致`);
  process.exit(1);
}
NODE

mkdir -p release
rm -f "release/txmeeting-info-extractor-v${VERSION}.zip"

(cd dist && zip -r "../release/txmeeting-info-extractor-v${VERSION}.zip" . -x "*.DS_Store")

# 360 变体：复制基础 dist 到临时目录再注入 update_url，绝不修改基础 dist
TMP360="release/360-dist"
rm -rf "$TMP360"
cp -R dist "$TMP360"
node - "$TMP360/manifest.json" <<'NODE'
const fs = require('fs');
const p = process.argv[2];
const m = JSON.parse(fs.readFileSync(p, 'utf8'));
m.update_url = 'http://upext.chrome.360.cn/intf.php?method=ExtUpdate.query';
fs.writeFileSync(p, JSON.stringify(m, null, 2));
NODE

mkdir -p .keys
echo "🔐 使用私钥 .keys/txmeeting.pem 生成 360 CRX（不存在时由 crx3 生成，请备份）"
npx crx3 "$TMP360" -o release/txmeeting.crx -p .keys/txmeeting.pem

cat > "release/功能说明.txt" <<EOF
腾讯会议记录提取器

功能：从腾讯会议云录制页面提取会议信息并导出为 Markdown 格式。
支持转写文本、纪要、章节、关键词、图文总结与模板纪要等。

官网：https://github.com/xlight/txmeeting-extractor
反馈：https://github.com/xlight/txmeeting-extractor/issues
联系邮箱：xbluelight@gmail.com
EOF

# 360 外层提交包（需要 4 张 560x350 截图；缺失时跳过并提示）
SHOTS_DIR="assets/screenshots"
if [ -f "$SHOTS_DIR/560x350-01.png" ] && [ -f "$SHOTS_DIR/560x350-02.png" ] && [ -f "$SHOTS_DIR/560x350-03.png" ] && [ -f "$SHOTS_DIR/560x350-04.png" ]; then
  TMP_BUNDLE="release/.360-bundle"
  rm -rf "$TMP_BUNDLE"
  mkdir -p "$TMP_BUNDLE/screenshots"
  cp release/txmeeting.crx release/功能说明.txt dist/icons/icon-48.png "$TMP_BUNDLE/"
  for i in 01 02 03 04; do cp "$SHOTS_DIR/560x350-$i.png" "$TMP_BUNDLE/screenshots/"; done
  rm -f "release/txmeeting-360-v${VERSION}.zip"
  (cd "$TMP_BUNDLE" && zip -r "../txmeeting-360-v${VERSION}.zip" . -x "*.DS_Store")
  rm -rf "$TMP_BUNDLE"
  echo "📦 360 外层提交包: release/txmeeting-360-v${VERSION}.zip"
else
  echo "⚠️ 缺少 assets/screenshots/560x350-01..04.png，跳过 360 外层提交包（补齐截图后重跑 pnpm run package）"
fi

echo "✅ 打包完成！"
echo "📦 文件位置: release/txmeeting-info-extractor-v${VERSION}.zip"
echo "📄 360 功能说明: release/功能说明.txt"
echo "📦 360 CRX: release/txmeeting.crx"
