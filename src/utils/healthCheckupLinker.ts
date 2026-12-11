import type {
  CanonicalCategory,
  HealthRiskTag,
  LinkedHealthCheckup,
  LinkedHealthFinding
} from '../types/insurance';

interface MetricReading {
  code?: string;
  name: string;
  value: number | null;
  displayValue?: string;
  statusText?: string;
  findingText?: string;
  date?: string;
}

interface RiskRule {
  tag: HealthRiskTag;
  label: string;
  codes: string[];
  keywords: string[];
  check: (val: number) => boolean;
  unit: string;
  affectedCategories: CanonicalCategory[];
}

const RISK_RULES: RiskRule[] = [
  {
    tag: 'hypertension',
    label: '혈압 주의 (수축기 경계 이상)',
    codes: ['BP_SYS'],
    keywords: ['수축기', '최고혈압', 'systolic', 'sbp'],
    check: (v) => v >= 125 && v < 260,
    unit: 'mmHg',
    affectedCategories: ['brain_vascular', 'heart_ischemic']
  },
  {
    tag: 'hypertension',
    label: '혈압 주의 (이완기 경계 이상)',
    codes: ['BP_DIA'],
    keywords: ['이완기', '최저혈압', 'diastolic', 'dbp'],
    check: (v) => v >= 82 && v < 160,
    unit: 'mmHg',
    affectedCategories: ['brain_vascular', 'heart_ischemic']
  },
  {
    tag: 'diabetes',
    label: '혈당 주의 (공복혈당 경계 이상)',
    codes: ['GLUCOSE_FASTING', 'HBA1C'],
    keywords: ['공복혈당', '식전혈당', '혈당', '당화혈색소', 'glucose', 'hba1c'],
    check: (v) => v >= 100 && v < 600,
    unit: 'mg/dL',
    affectedCategories: ['brain_vascular', 'heart_ischemic', 'disability_disease']
  },
  {
    tag: 'dyslipidemia',
    label: '이상지질혈증·심혈관 주의',
    codes: ['CHOL_TOTAL', 'CHOL_LDL', 'TRIGLYCERIDE', 'ULTRASOUND_CARDIAC', 'CK_MB'],
    keywords: ['총콜레스테롤', 'ldl', '중성지방', '심장초음파', '대동맥판막', 'ckmb'],
    check: (v) => v >= 200 && v < 1500,
    unit: '',
    affectedCategories: ['brain_vascular', 'heart_ischemic']
  },
  {
    tag: 'liver',
    label: '간기능·간염 주의 (AST/항체 추적)',
    codes: ['LIVER_AST', 'LIVER_ALT', 'GGT', 'HEPC_ANTIBODY', 'HEPB_SURFACE_ANTIGEN'],
    keywords: ['ast', 'sgot', 'alt', 'sgpt', '감마', 'gtp', 'c형간염', 'b형간염'],
    check: (v) => v >= 41 && v < 2000,
    unit: 'IU/L',
    affectedCategories: ['cancer_general', 'surgery_disease']
  },
  {
    tag: 'kidney',
    label: '신장기능 주의',
    codes: ['CREATININE', 'GFR'],
    keywords: ['크레아티닌', '사구체', 'creatinine', 'gfr'],
    check: (v) => v >= 1.2 && v < 20,
    unit: 'mg/dL',
    affectedCategories: ['disability_disease', 'surgery_disease']
  },
  {
    tag: 'obesity',
    label: '체질량지수(BMI)·갑상선 추적관찰',
    codes: ['BMI', 'ULTRASOUND_THYROID'],
    keywords: ['체질량', 'bmi', '갑상선초음파', '갑상선'],
    check: (v) => v >= 25 && v < 60,
    unit: 'kg/m²',
    affectedCategories: ['cancer_similar', 'surgery_disease']
  }
];

const ABNORMAL_STATUS_KEYWORDS = [
  '주의',
  '경계',
  '이상',
  '의심',
  '질환의심',
  '추적관찰',
  '비정상',
  '높음',
  '낮음',
  '위험',
  'caution',
  'warning',
  'abnormal'
];

function normalizeKey(raw: string): string {
  return raw.toLowerCase().replace(/[\s_\-()·/]/g, '');
}

function parseNumericValue(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/,/g, '').trim();
    const match = cleaned.match(/^(-?\d+(?:\.\d+)?)/);
    if (match) {
      const n = Number(match[1]);
      return Number.isFinite(n) ? n : null;
    }
  }
  return null;
}

/** v3.05 checkups[] 구조 및 일반 JSON 트리 통합 수집 */
function collectReadings(
  node: unknown,
  currentDate: string | undefined,
  readings: MetricReading[],
  allDates: string[]
): void {
  if (node === null || node === undefined) return;

  if (Array.isArray(node)) {
    for (const item of node) {
      collectReadings(item, currentDate, readings, allDates);
    }
    return;
  }

  if (typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;

  // meta.date 추출 (health-checkup-app v3.05 표준)
  let foundDate = currentDate;
  if (obj.meta && typeof obj.meta === 'object') {
    const meta = obj.meta as Record<string, unknown>;
    if (typeof meta.date === 'string' && /\d{4}/.test(meta.date)) {
      foundDate = meta.date.slice(0, 10);
    }
  }
  if (!foundDate && typeof obj.date === 'string' && /\d{4}/.test(obj.date)) {
    foundDate = obj.date.slice(0, 10);
  }
  if (foundDate) allDates.push(foundDate);

  // metrics 또는 procedures 개별 항목 감지
  const labelVal = obj.name ?? obj.label ?? obj.item ?? obj.metric ?? obj.title;
  const codeVal = typeof obj.code === 'string' ? obj.code.toUpperCase() : undefined;
  const statusVal =
    typeof obj.status === 'string'
      ? obj.status.trim()
      : typeof obj.judgment === 'string'
        ? obj.judgment.trim()
        : undefined;
  const findingVal = typeof obj.finding === 'string' ? obj.finding.trim() : undefined;
  const displayVal = typeof obj.displayValue === 'string' ? obj.displayValue.trim() : undefined;

  // numericValue 최우선 확인
  const rawNumeric =
    obj.numericValue !== undefined
      ? obj.numericValue
      : obj.value ?? obj.result ?? obj.measuredValue ?? obj.score;

  if (typeof labelVal === 'string' && (rawNumeric !== undefined || statusVal !== undefined)) {
    const num = parseNumericValue(rawNumeric);
    readings.push({
      code: codeVal,
      name: labelVal,
      value: num,
      displayValue: displayVal,
      statusText: statusVal,
      findingText: findingVal,
      date: foundDate
    });
  }

  for (const v of Object.values(obj)) {
    if (typeof v === 'object' && v !== null) {
      collectReadings(v, foundDate, readings, allDates);
    }
  }
}

export function parseHealthCheckupJson(
  jsonText: string,
  fileName: string
): LinkedHealthCheckup {
  let rawData: unknown;
  try {
    rawData = JSON.parse(jsonText);
  } catch {
    throw new Error('유효한 JSON 파일이 아닙니다. 건강검진 앱에서 내보낸 JSON 파일을 선택해 주세요.');
  }

  const readings: MetricReading[] = [];
  const allDates: string[] = [];
  collectReadings(rawData, undefined, readings, allDates);

  if (readings.length === 0) {
    throw new Error('JSON 파일에서 건강검진 수치 항목을 찾지 못했습니다.');
  }

  // 가장 최근 검진 날짜 기준 필터링 (예: 2026-07-30)
  const sortedDates = [...new Set(allDates)].sort((a, b) => b.localeCompare(a));
  const latestCheckupDate = sortedDates[0];
  const targetReadings = latestCheckupDate
    ? readings.filter((r) => r.date === latestCheckupDate)
    : readings;

  const findingsByTag = new Map<HealthRiskTag, LinkedHealthFinding>();

  for (const reading of targetReadings) {
    const normName = normalizeKey(reading.name);
    const hasExplicitStatusWarning =
      Boolean(reading.statusText) &&
      ABNORMAL_STATUS_KEYWORDS.some((kw) =>
        reading.statusText!.toLowerCase().includes(kw)
      );

    for (const rule of RISK_RULES) {
      const matchedCode = Boolean(reading.code && rule.codes.includes(reading.code));
      const matchedKeyword = rule.keywords.some((kw) => normName.includes(kw));
      if (!matchedCode && !matchedKeyword) continue;

      const exceedsThreshold = reading.value !== null && rule.check(reading.value);
      if (!exceedsThreshold && !hasExplicitStatusWarning) continue;

      if (!findingsByTag.has(rule.tag)) {
        const valText =
          reading.displayValue ??
          (reading.value !== null ? `${reading.value} ${rule.unit}`.trim() : '');
        const statusPart = reading.statusText ? ` [${reading.statusText}]` : '';
        const evidenceStr = valText
          ? `${reading.name} ${valText}${statusPart}`
          : `${reading.name}${statusPart}`;

        findingsByTag.set(rule.tag, {
          tag: rule.tag,
          label: rule.label,
          evidence: evidenceStr,
          affectedCategories: rule.affectedCategories
        });
      }
    }
  }

  return {
    sourceFileName: fileName,
    importedAt: new Date().toISOString(),
    latestCheckupDate,
    findings: Array.from(findingsByTag.values())
  };
}