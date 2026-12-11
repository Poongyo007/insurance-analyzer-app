import { GoogleGenAI, Type, type Schema } from '@google/genai';
import type {
  CanonicalCategory,
  CoverageItem,
  Policy,
  PolicyStatus,
  RenewalType,
  ScopeTier
} from '../types/insurance';
import type { ProcessedDocument } from './pdfProcessor';
import { getSavedApiKey, getSavedModel } from './apiKeyStorage';

export interface ParsedInsuranceResult {
  policy: Omit<Policy, 'id' | 'profileId' | 'createdAt' | 'updatedAt'>;
  coverages: Omit<CoverageItem, 'id' | 'policyId' | 'profileId'>[];
}

const VALID_CATEGORIES: CanonicalCategory[] = [
  'indemnity', 'cancer_general', 'cancer_similar', 'cancer_treatment',
  'brain_vascular', 'heart_ischemic', 'surgery_disease', 'surgery_injury',
  'disability_disease', 'disability_injury', 'death_disease', 'death_injury',
  'driver', 'liability', 'dementia_care', 'other'
];

const INSURANCE_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    policy: {
      type: Type.OBJECT,
      properties: {
        insurer: { type: Type.STRING, description: '보험사명 (예: 메트라이프, 삼성화재, DB손해보험)' },
        productName: { type: Type.STRING, description: '정확한 보험 상품명' },
        policyNumber: { type: Type.STRING, description: '증권번호 (없으면 빈 문자열)' },
        insuredName: { type: Type.STRING, description: '피보험자 성명 (마스킹 포함 원문)' },
        contractDate: { type: Type.STRING, description: '계약일 YYYY-MM-DD 형식' },
        monthlyPremium: { type: Type.INTEGER, description: '월 납입 보험료 (원 단위 정수, 예: 85400)' },
        paymentPeriodYears: { type: Type.INTEGER, description: '납입기간 년수 (예: 20년납이면 20, 전기납이면 0)' },
        paymentEndDate: {
          type: Type.STRING,
          description: '납입 종료 연월 YYYY-MM 형식 (예: 2020-05 가입 20년납 -> 2040-05). 갱신형 전기납은 "전기납"'
        },
        maturityDescription: { type: Type.STRING, description: '보장 만기 (예: 100세 만기, 80세 만기, 종신)' },
        renewalType: { type: Type.STRING, enum: ['non_renewable', 'renewable', 'mixed'] },
        renewalCycleYears: { type: Type.INTEGER, description: '갱신 주기(년). 비갱신이면 0' },
        status: { type: Type.STRING, enum: ['active', 'paid_up', 'expired'] },
        aiPolicySummary: { type: Type.STRING, description: '이 증권의 핵심 장점과 주의할 점 2줄 요약' }
      },
      required: [
        'insurer', 'productName', 'contractDate', 'monthlyPremium',
        'paymentPeriodYears', 'paymentEndDate', 'maturityDescription',
        'renewalType', 'status', 'aiPolicySummary'
      ]
    },
    coverages: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          originalName: { type: Type.STRING, description: '증권에 기재된 원본 담보/특약명' },
          category: { type: Type.STRING, enum: VALID_CATEGORIES },
          amount: { type: Type.INTEGER, description: '가입금액(원 단위 정수). 1,000만원 -> 10000000' },
          scopeTier: { type: Type.STRING, enum: ['broad', 'medium', 'narrow', 'na'] },
          scopeNote: { type: Type.STRING, description: '보장 범위 근거 (예: 뇌혈관질환 I60~I69 전체 포함 / 뇌출혈만 보장)' },
          isRenewable: { type: Type.BOOLEAN, description: '갱신형 특약 여부' },
          coverageMaturity: { type: Type.STRING, description: '개별 특약 만기 (예: 100세, 80세, 3년갱신)' },
          summary: { type: Type.STRING, description: '비전문가도 바로 이해하는 지급 조건 한 줄 해설' },
          conditions: { type: Type.STRING, description: '면책기간(90일), 감액(1년 미만 50%), 연간 한도 등 주의사항' }
        },
        required: ['originalName', 'category', 'amount', 'scopeTier', 'isRenewable', 'summary']
      }
    }
  },
  required: ['policy', 'coverages']
};

const SYSTEM_PROMPT = `
당신은 대한민국 보험 계리 및 보장분석 전문가입니다.
제공된 보험사 공식 증권 페이지 이미지와 추출 텍스트를 정밀하게 분석하여 JSON으로 반환하세요.

[필수 파싱 규칙]
1. 금액 단위 변환: 증권 표의 단위가 '만원' 또는 '천원'인 경우가 많습니다. 반드시 '원(KRW) 단위 정수'로 환산하세요.
   - 예: 가입금액 3,000 (단위: 만원) -> 30000000 / 1억원 -> 100000000 / 50만원 -> 500000
   - 달러(USD) 종신/저축보험 등 외화 증권인 경우 원화 환산 추정액(1 USD ≈ 1,400 KRW)으로 표기하고 summary에 원화 환산 기준 및 원래 외화 금액을 명시하세요.
2. 표준 카테고리(category) 매핑 기준:
   - indemnity: 실손의료비(급여/비급여/3대비급여 포함)
   - cancer_general: 일반암 진단비 (유사암 제외)
   - cancer_similar: 유사암·소액암(갑상선, 기타피부, 제자리암, 경계성종양) 진단비
   - cancer_treatment: 항암방사선, 항암약물, 표적항암, 암주요치료비
   - brain_vascular: 뇌혈관질환, 뇌졸중, 뇌출혈 진단비 모두 여기로 매핑하되 scopeTier로 등급 구분
   - heart_ischemic: 허혈성심장질환, 급성심근경색, 심혈관 진단비 모두 여기로 매핑하되 scopeTier로 등급 구분
   - surgery_disease / surgery_injury: 질병수술비(1~5종 포함) / 상해수술비(1~5종 포함)
   - disability_disease / disability_injury: 질병후유장해 / 상해후유장해
   - death_disease / death_injury: 질병사망 / 상해사망 (일반사망·종신사망은 death_disease로 분류)
   - driver: 교통사고처리지원금, 변호사선임비용, 자동차사고벌금
   - liability: 가족일상생활배상책임, 일상생활배상책임
   - dementia_care: 치매진단비, 간병인사용일당, 장기요양등급
   - other: 입원일당, 골절진단, 화상, 치아 등 위 15개에 해당하지 않는 특약
3. 보장 범위 등급(scopeTier) 엄격 판정:
   - brain_vascular: 뇌혈관질환(I60~I69) -> "broad", 뇌졸중 -> "medium", 뇌출혈 단독 -> "narrow"
   - heart_ischemic: 허혈성심장질환(I20~I25) -> "broad", 급성심근경색 단독 -> "narrow"
   - disability_*: 3% 이상 -> "broad", 50% 이상 -> "medium", 80% 이상 단독 -> "narrow"
   - cancer_general: 생식기암 포함 일반암 -> "broad", 소액암 분리로 좁은 경우 -> "medium"
   - 해당 없으면 "na"
4. 납입 종료일(paymentEndDate) 계산:
   - 계약일(contractDate) + 납입기간(paymentPeriodYears)으로 YYYY-MM 계산.
   - 갱신형 전기납이거나 만기까지 계속 내는 구조면 "전기납"으로 표기.
   - 이미 현재 시점보다 납입 종료일이 지났다면 status="paid_up"으로 표기.
5. 누락 금지: 특약표의 핵심 담보를 빠짐없이 추출하고, 증권에 없는 가짜 특약을 지어내지 마세요.
`.trim();

type ContentPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function isTemporaryServerError(rawMsg: string): boolean {
  const lower = rawMsg.toLowerCase();
  return (
    rawMsg.includes('503') ||
    rawMsg.includes('500') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('internal')
  );
}

function getFallbackModelCandidates(primaryModel: string): string[] {
  const defaults = ['gemini-3.5-flash-lite', 'gemini-3.5-flash'];
  return defaults.filter((m) => m !== primaryModel);
}

function sanitizeParsedData(
  raw: ParsedInsuranceResult,
  fileName: string
): ParsedInsuranceResult {
  const validSet = new Set<string>(VALID_CATEGORIES);
  const validRenewals: RenewalType[] = ['non_renewable', 'renewable', 'mixed'];
  const validStatus: PolicyStatus[] = ['active', 'paid_up', 'expired'];
  const validTiers: ScopeTier[] = ['broad', 'medium', 'narrow', 'na'];

  const p = raw.policy;
  const policy: ParsedInsuranceResult['policy'] = {
    insurer: p.insurer?.trim() || '미확인 보험사',
    productName: p.productName?.trim() || fileName.replace(/\.pdf$/i, ''),
    policyNumber: p.policyNumber?.trim() || undefined,
    insuredName: p.insuredName?.trim() || undefined,
    contractDate: p.contractDate?.trim() || new Date().toISOString().slice(0, 10),
    monthlyPremium: Math.max(0, Math.round(Number(p.monthlyPremium) || 0)),
    paymentPeriodYears: Math.max(0, Math.round(Number(p.paymentPeriodYears) || 0)),
    paymentEndDate: p.paymentEndDate?.trim() || '확인 불가',
    maturityDescription: p.maturityDescription?.trim() || '확인 불가',
    renewalType: validRenewals.includes(p.renewalType) ? p.renewalType : 'non_renewable',
    renewalCycleYears: p.renewalCycleYears ? Math.max(0, p.renewalCycleYears) : undefined,
    status: validStatus.includes(p.status) ? p.status : 'active',
    sourceFileName: fileName,
    aiPolicySummary: p.aiPolicySummary?.trim() || '증권 요약 정보가 추출되었습니다.'
  };

  const coverages: ParsedInsuranceResult['coverages'] = (raw.coverages || []).map((c) => ({
    originalName: c.originalName?.trim() || '미확인 특약',
    category: validSet.has(c.category) ? c.category : 'other',
    amount: Math.max(0, Math.round(Number(c.amount) || 0)),
    scopeTier: validTiers.includes(c.scopeTier) ? c.scopeTier : 'na',
    scopeNote: c.scopeNote?.trim() || undefined,
    isRenewable: Boolean(c.isRenewable),
    coverageMaturity: c.coverageMaturity?.trim() || undefined,
    summary: c.summary?.trim() || '세부 보장 내용 확인 필요',
    conditions: c.conditions?.trim() || undefined,
    isEdited: false
  }));

  return { policy, coverages };
}

async function requestParseOnce(
  ai: GoogleGenAI,
  model: string,
  contentParts: ContentPart[]
): Promise<string> {
  const response = await ai.models.generateContent({
    model,
    contents: [{ role: 'user', parts: contentParts }],
    config: {
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      responseSchema: INSURANCE_RESPONSE_SCHEMA,
      temperature: 0.1
    }
  });

  if (!response.text) {
    throw new Error('AI 응답이 비어 있습니다.');
  }
  return response.text;
}

export async function analyzeInsuranceDocument(
  doc: ProcessedDocument,
  onProgress?: (msg: string) => void
): Promise<ParsedInsuranceResult> {
  const apiKey = getSavedApiKey();
  if (!apiKey) {
    throw new Error('Gemini API 키가 설정되지 않았습니다. 우측 상단 설정에서 키를 먼저 입력해 주세요.');
  }

  const primaryModel = getSavedModel();
  const ai = new GoogleGenAI({ apiKey });

  const combinedTextHints = doc.parts
    .filter((p) => p.extractedText.length > 0)
    .map((p) => `--- [Page ${p.pageNumber} 추출 텍스트 참고] ---\n${p.extractedText.slice(0, 2500)}`)
    .join('\n\n');

  const contentParts: ContentPart[] = [
    {
      text: `파일명: ${doc.fileName} (전체 ${doc.totalPages}쪽 중 핵심 ${doc.selectedPages.join(', ')}쪽 추출). 아래 증권 이미지와 텍스트를 대조하여 빠짐없이 정확히 파싱하세요.`
    }
  ];

  for (const part of doc.parts) {
    contentParts.push({
      inlineData: {
        mimeType: part.mimeType,
        data: part.base64Data
      }
    });
  }

  if (combinedTextHints) {
    contentParts.push({ text: combinedTextHints });
  }

  const retryDelaysMs = [0, 1500, 3000];
  let responseText: string | undefined;
  let lastErrorMsg = '';

  // 1차: 선택한 기본 모델로 최대 3회 지수 백오프 자동 재시도
  for (let attempt = 0; attempt < retryDelaysMs.length; attempt++) {
    const delay = retryDelaysMs[attempt];
    if (delay > 0) {
      onProgress?.(
        `서버 혼잡(503) 감지 — ${(delay / 1000).toFixed(1)}초 후 자동 재시도 (${attempt + 1}/${retryDelaysMs.length})...`
      );
      await sleep(delay);
    }

    onProgress?.(
      attempt === 0
        ? `AI(${primaryModel})가 ${doc.parts.length}쪽 증권 데이터를 분석 중...`
        : `AI(${primaryModel}) 재시도 분석 중 (${attempt + 1}/${retryDelaysMs.length})...`
    );

    try {
      responseText = await requestParseOnce(ai, primaryModel, contentParts);
      break;
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      lastErrorMsg = rawMsg;

      // 503/500 일시적 서버 혼잡이 아니면 즉시 중단
      if (!isTemporaryServerError(rawMsg)) {
        break;
      }
    }
  }

  // 2차: 일시적 혼잡(503) 지속 시 대체 모델로 자동 폴백
  if (!responseText && isTemporaryServerError(lastErrorMsg)) {
    const fallbacks = getFallbackModelCandidates(primaryModel);
    for (const fallbackModel of fallbacks) {
      try {
        onProgress?.(`기본 모델 혼잡 지속 — 대체 모델(${fallbackModel})로 자동 전환 중...`);
        await sleep(1000);
        responseText = await requestParseOnce(ai, fallbackModel, contentParts);
        break;
      } catch (err: unknown) {
        lastErrorMsg = err instanceof Error ? err.message : String(err);
      }
    }
  }

  if (!responseText) {
    if (lastErrorMsg.includes('404') || lastErrorMsg.includes('NOT_FOUND')) {
      throw new Error(
        `선택한 모델(${primaryModel})을 사용할 수 없습니다. 설정(톱니바퀴)에서 [실시간 모델 조회]를 눌러 최신 모델(예: gemini-3.5-flash-lite)로 변경해 주세요.`
      );
    }
    if (lastErrorMsg.includes('429') || lastErrorMsg.includes('RESOURCE_EXHAUSTED')) {
      throw new Error(
        'API 분당 호출 한도(429)에 도달했습니다. 1분 정도 지난 뒤 실패한 파일만 재시도해 주세요.'
      );
    }
    if (isTemporaryServerError(lastErrorMsg)) {
      throw new Error(
        '현재 Google AI 서버에 요청이 일시적으로 몰려 있습니다(503). 3회 자동 재시도 및 대체 모델 전환에도 지연이 지속되니 잠시 후 [재시도] 버튼을 눌러주세요.'
      );
    }
    throw new Error(`AI 분석 오류: ${lastErrorMsg}`);
  }

  let parsed: ParsedInsuranceResult;
  try {
    parsed = JSON.parse(responseText) as ParsedInsuranceResult;
  } catch {
    throw new Error('AI 응답 JSON 파싱에 실패했습니다. 설정에서 다른 모델로 변경 후 재시도해 주세요.');
  }

  return sanitizeParsedData(parsed, doc.fileName);
}