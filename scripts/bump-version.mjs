import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const appInfoPath = path.join(rootDir, 'src', 'constants', 'appInfo.ts');
const packageJsonPath = path.join(rootDir, 'package.json');

const bumpType = process.argv[2];
if (bumpType !== 'minor' && bumpType !== 'major') {
  console.error('사용법: node scripts/bump-version.mjs <minor|major>');
  process.exit(1);
}

// 1. 한국 표준시(KST, UTC+9) 기준 오늘 날짜 (YYYY-MM-DD) 생성
const now = new Date();
const kstDate = new Date(now.getTime() + 9 * 60 * 60 * 1000);
const todayKst = kstDate.toISOString().slice(0, 10);

// 2. src/constants/appInfo.ts 현재 버전 읽기 및 계산
const appInfoRaw = fs.readFileSync(appInfoPath, 'utf8');
const versionMatch = appInfoRaw.match(/export const APP_VERSION = 'v(\d+)\.(\d{2})';/);

if (!versionMatch) {
  console.error('src/constants/appInfo.ts에서 APP_VERSION 형식을 찾을 수 없습니다. (예: v1.00)');
  process.exit(1);
}

let major = Number(versionMatch[1]);
let minor = Number(versionMatch[2]);
const prevVersion = `v${major}.${String(minor).padStart(2, '0')}`;

if (bumpType === 'major') {
  major += 1;
  minor = 0;
} else {
  minor += 1;
  if (minor >= 100) {
    major += 1;
    minor = 0;
  }
}

const nextVersion = `v${major}.${String(minor).padStart(2, '0')}`;
const nextSemver = `${major}.0.${minor}`;

// 3. src/constants/appInfo.ts 덮어쓰기 (버전 + 최신 업데이트 날짜)
const updatedAppInfo = appInfoRaw
  .replace(
    /export const APP_VERSION = 'v\d+\.\d{2}';/,
    `export const APP_VERSION = '${nextVersion}';`
  )
  .replace(
    /export const APP_LAST_UPDATED = '\d{4}-\d{2}-\d{2}';/,
    `export const APP_LAST_UPDATED = '${todayKst}';`
  );

fs.writeFileSync(appInfoPath, updatedAppInfo, 'utf8');

// 4. package.json 버전(SemVer) 동기화
const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
pkg.version = nextSemver;
fs.writeFileSync(packageJsonPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

console.log(`[버전 자동 갱신 완료] ${prevVersion} -> ${nextVersion} (업데이트 날짜: ${todayKst}, package.json: ${nextSemver})`);