import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

console.log('🧪 版本信息测试脚本');
console.log('='.repeat(50));
console.log('');

// 颜色输出函数
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function success(msg) {
  console.log(`${colors.green}✅ ${msg}${colors.reset}`);
}

function error(msg) {
  console.log(`${colors.red}❌ ${msg}${colors.reset}`);
}

function info(msg) {
  console.log(`${colors.blue}ℹ️  ${msg}${colors.reset}`);
}

function warn(msg) {
  console.log(`${colors.yellow}⚠️  ${msg}${colors.reset}`);
}

// 测试计数器
let passed = 0;
let failed = 0;

function test(name, condition, details = '') {
  if (condition) {
    success(name);
    if (details) console.log(`   ${colors.cyan}${details}${colors.reset}`);
    passed++;
  } else {
    error(name);
    if (details) console.log(`   ${colors.red}${details}${colors.reset}`);
    failed++;
  }
}

console.log('📦 检查 dist 目录...');
if (!fs.existsSync(distDir)) {
  error('dist 目录不存在，请先运行 npm run build');
  process.exit(1);
}
success('dist 目录存在');
console.log('');

// 1. 检查 version.json
console.log('📄 检查 version.json...');
const versionJsonPath = path.join(distDir, 'version.json');
if (fs.existsSync(versionJsonPath)) {
  try {
    const versionData = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8'));
    test('version.json 存在且可解析', true, `版本: ${versionData.version}`);
    test('包含 version 字段', !!versionData.version);
    test('包含 chromeVersion 字段', !!versionData.chromeVersion);
    test('包含 originalVersion 字段', !!versionData.originalVersion);
    test('包含 buildTimestamp 字段', !!versionData.buildTimestamp);
    test('包含 buildDate 字段', !!versionData.buildDate);
    test('包含 buildDateLocal 字段', !!versionData.buildDateLocal);
    test('包含 buildNumber 字段', !!versionData.buildNumber);
    
    // 验证版本号格式
    const versionPattern = /^\d+\.\d+\.\d+-build\.\d{12}$/;
    test('version 字段格式正确', versionPattern.test(versionData.version), 
      `期望格式: X.Y.Z-build.YYYYMMDDHHMM`);
    
    const chromeVersionPattern = /^\d+\.\d+\.\d+$/;
    test('chromeVersion 字段格式正确', chromeVersionPattern.test(versionData.chromeVersion),
      `期望格式: X.Y.Z`);
    
    console.log('');
    info('version.json 内容:');
    console.log(JSON.stringify(versionData, null, 2));
  } catch (e) {
    error(`version.json 解析失败: ${e.message}`);
    failed++;
  }
} else {
  error('version.json 不存在');
  failed++;
}
console.log('');

// 2. 检查 manifest.json
console.log('📋 检查 manifest.json...');
const manifestPath = path.join(distDir, 'manifest.json');
if (fs.existsSync(manifestPath)) {
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    test('manifest.json 存在且可解析', true, `版本: ${manifest.version}`);
    
    // 检查 version 字段格式 (Chrome扩展标准格式: X.Y.Z，1-4 段且每段 0-65535)
    const chromeVersionPattern = /^\d+\.\d+\.\d+$/;
    test('manifest.version 是有效的Chrome版本号格式', 
      chromeVersionPattern.test(manifest.version),
      `当前值: ${manifest.version}, 期望格式: X.Y.Z`);
    
    // 检查 version_name 字段
    test('manifest.version_name 存在', !!manifest.version_name);
    
    const detailedVersionPattern = /^\d+\.\d+\.\d+-build\.\d{12}$/;
    test('manifest.version_name 格式正确', 
      detailedVersionPattern.test(manifest.version_name),
      `当前值: ${manifest.version_name}, 期望格式: X.Y.Z-build.YYYYMMDDHHMM`);
    
    // 验证版本号一致性
    let versionJsonData;
    try {
      versionJsonData = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8'));
      test('manifest.version 与 version.json.chromeVersion 一致',
        manifest.version === versionJsonData.chromeVersion,
        `manifest.version: ${manifest.version}, chromeVersion: ${versionJsonData.chromeVersion}`);
    } catch (e) {
      warn('无法验证版本号一致性: version.json 不存在或解析失败');
    }
    
    console.log('');
    info('manifest.json 版本信息:');
    console.log(`  version: ${manifest.version}`);
    console.log(`  version_name: ${manifest.version_name}`);
  } catch (e) {
    error(`manifest.json 解析失败: ${e.message}`);
    failed++;
  }
} else {
  error('manifest.json 不存在');
  failed++;
}
console.log('');

// 3. 检查脚本中的版本注入
console.log('🔧 检查版本信息注入...');
const scripts = [
  { path: 'background/background.js', name: 'Background Script' },
  { path: 'content/content.js', name: 'Content Script' },
  { path: 'content/injected.js', name: 'Injected Script' },
];

for (const script of scripts) {
  const scriptPath = path.join(distDir, script.path);
  if (fs.existsSync(scriptPath)) {
    const content = fs.readFileSync(scriptPath, 'utf8');
    const hasVersionInjection = content.includes('__TXMEETING_VERSION__');
    const hasBuildInfoInjection = content.includes('__TXMEETING_BUILD_INFO__');
    const hasConsoleLog = content.includes('[TXMeeting]');
    
    test(`${script.name} 包含版本注入`, hasVersionInjection);
    test(`${script.name} 包含构建信息注入`, hasBuildInfoInjection);
    test(`${script.name} 包含控制台日志`, hasConsoleLog);
  } else {
    error(`${script.name} 文件不存在: ${script.path}`);
    failed++;
  }
}
console.log('');

// 4. 生成测试报告
console.log('📊 测试报告');
console.log('='.repeat(50));
console.log(`通过: ${colors.green}${passed}${colors.reset}`);
console.log(`失败: ${failed > 0 ? colors.red : colors.green}${failed}${colors.reset}`);
console.log(`总计: ${passed + failed}`);

if (failed === 0) {
  console.log('');
  success('所有测试通过! 🎉');
  console.log('');
  info('调试命令:');
  console.log('  1. 打开 Chrome 扩展页面');
  console.log('  2. 访问腾讯会议录播页面');
  console.log('  3. 打开开发者工具控制台');
  console.log('  4. 输入: window.__TXMEETING_VERSION__');
  console.log('  5. 输入: window.__TXMEETING_BUILD_INFO__');
  console.log('');
  info('版本信息说明:');
  console.log('  - manifest.version: Chrome扩展标准版本号 (X.Y.Z，1-4 段且每段 0-65535)');
  console.log('  - manifest.version_name: 详细版本号 (包含构建时间戳)');
  console.log('  - 在 chrome://extensions 中查看扩展详情可看到两个版本号');
} else {
  console.log('');
  error('部分测试失败，请检查构建过程');
  process.exit(1);
}
