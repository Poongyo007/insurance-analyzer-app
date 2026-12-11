import { GoogleGenAI, Type, type Schema } from '@google/genai';
import type { CoverageItem, Policy } from '../types/insurance';
import {
  formatKRW,
  formatManWon,
  type InsuranceAnalysisReport
} from '../utils/analyzer';
import { getSavedApiKey, getSavedModel } from './apiKeyStorage';

export interface AiActionPlanItem {
  priority: '긴급' | '권장' | '장기';
  title: string;
  detail: string;
  estimatedImpact: string;
}

export interface AiRecommendedAddition {
  name: string;
  suggestedAmount: string;
  reason: string;
}

export interface AiComprehensiveReport {
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  headline: string;
  executiveSummary: string[];
  strengths: string[];
  weaknesses: string[];
  actionPlan: AiActionPlanItem[];
  recommendedAdditions: AiRecommendedAddition[];
  premiumAdvice: string;
  generatedAt: string;
  modelUsed: string;
}

const REPORT_CACHE_PREFIX = 'insurance_analyzer_ai_report_v1_';

export function getCachedAiReport(profileId: number): AiComprehensiveReport | null {
  try {
    const raw = localStorage.getItem(`${REPORT_CACHE_PREFIX}${profileId}`);
    if (!raw) return null;
    return JSON.parse(raw) as AiComprehensiveReport;
  } catch {
    return null;
  }
}

export function saveCachedAiReport(
  profileId: number,
  report: AiComprehensiveReport
): void {
  localStorage.setItem(`${REPORT_CACHE_PREFIX}${profileId}`, JSON.stringify(report));
}

export function clearCachedAiReport(profileId: number): void {
  localStorage.removeItem(`${REPORT_CACHE_PREFIX}${profileId}`);
}

const REPORT_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    grade: { type: Type.STRING, enum: ['S', 'A', 'B', 'C', 'D'] },
    headline: {
      type: Type.STRING,
      description: '현재 보험 포트폴리오를 관통하는 직관적인 한 줄 총평 (40자 이내)'
    },
    executiveSummary: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '핵심 결론 3줄 요약 (구체적 수치 포함)'
    },
    strengths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '현재 유지 중인 보장 중 잘 구성된 강점 2~4가지'
    },
    weaknesses: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '부족·중복·좁은 범위·갱신 리스크 등 시급한 약점 2~4가지'
    },
    actionPlan: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          priority: { type: Type.STRING, enum: ['긴급', '권장', '장기'] },
          title: { type: Type.STRING, description: '실행 항목 제목' },
          detail: { type: Type.STRING, description: '구체적으로 어떤 증권/특약을 어떻게 조정할지 실행 가이드' },
          estimatedImpact: { type: Type.STRING, description: '예상 효과 (예: 월 보험료 절감 또는 핵심 공백 해소)' }
        },
        required: ['priority', 'title', 'detail', 'estimatedImpact']
      }
    },
    recommendedAdditions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: '증권에 누락되어 추천하는 보장 항목명' },
          suggestedAmount: { type: Type.STRING, description: '권장 가입금액 (예: 2,000만 원)' },
          reason: { type: Type.STRING, description: '해당 연령·성별·생활 조건 기준 추천 사유' }
        },
        required: ['name', 'suggestedAmount', 'reason']
      }
    },
    premiumAdvice: {
      type: Type.STRING,
      description: '월 보험료 적정성, 비갱신/갱신 비중, 납입 만기 시점을 고려한 자금 흐름 전략 (3~4문장)'
    }
  },
  required: [
    'grade',
    'headline',
    'executiveSummary',
    'strengths',
    'weaknesses',
    'actionPlan',
    'recommendedAdditions',
    'premiumAdvice'
  ]
};

const REPORT_SYSTEM_PROMPT = `
당신은 대한민국 독립 보험 계리·보장분석 컨설턴트입니다.
특정 보험사 영업 편향 없이 오직 가입자의 재무 효율과 실질 보상 가능성(가성비·보장 범위·중복 제거) 관점에서 냉정하고 객관적인 종합 리포트를 작성하세요.

[분석 원칙]
1. 두괄식·수치 기반: 막연한 표현 대신 전달된 보장금액, 부족/초과 금액, 월 보험료, 납입 종료 연월 수치를 직접 인용하세요.
2. 해지 신중 원칙: 구형 실손(1~2세대)이나 이미 납입이 상당 부분 진행된 비갱신 핵심 담보는 무조건 해지를 권하지 말고 '유지 vs 부분 감액(배서)' 대안을 제시하세요.
3. 중복·범위 핵심 지적: 실손/일배책 중복은 즉각 정리 권고, 뇌출혈/급성심근경색 단독 보유는 뇌혈관(I60~I69)/허혈성심장(I20~I25) 보완을 명확히 구분해 제안하세요.
4. 연령·성별 맞춤: 피보험자의 연령, 성별, 운전 여부, 부양가족 여부에 맞춰 증권에 없는 필수 담보만 엄선해 추천하세요.
`.trim();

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

function buildSanitizedPromptPayload(
  report: InsuranceAnalysisReport,
  policies: Policy[],
  coverages: CoverageItem[]
): string {
  const payload = {
    profile: {
      age: report.profileAge,
      gender: report.profile.gender === 'M' ? '남성' : '여성',
      isDriver: report.profile.isDriver,
      hasDependents: report.profile.hasDependents,
      monthlyIncome: report.profile.monthlyIncome
        ? formatManWon(report.profile.monthlyIncome)
        : '미입력'
    },
    summary: {
      activePolicyCount: report.activePolicyCount,
      paidUpPolicyCount: report.paidUpPolicyCount,
      overallScore: report.overallScore,
      totalMonthlyPremium: formatKRW(report.totalMonthlyPremium),
      fixedMonthlyPremium: formatKRW(report.fixedMonthlyPremium),
      renewableMonthlyPremium: formatKRW(report.renewableMonthlyPremium),
      renewablePremiumRatio: `${report.renewablePremiumRatio}%`,
      totalRemainingPayment: formatManWon(report.totalRemainingPayment),
      hasLifelongPolicies: report.hasLifelongPolicies,
      incomePremiumRatio:
        report.incomePremiumRatio !== null ? `${report.incomePremiumRatio}%` : '미계산'
    },
    categoryGaps: report.categoryAnalyses.map((c) => ({
      category: c.benchmark.label,
      priority: c.benchmark.priority,
      status: c.status,
      currentAmount: formatManWon(c.currentAmount),
      targetAmount: formatManWon(c.targetAmount),
      gapAmount: formatManWon(c.gapAmount),
      enrolledPolicyCount: c.enrolledPolicyCount,
      bestScopeTier: c.bestScopeTier,
      scopeWarning: c.scopeWarningMessage ?? null
    })),
    policies: policies.map((p) => ({
      insurer: p.insurer,
      productName: p.productName,
      contractDate: p.contractDate,
      monthlyPremium: formatKRW(p.monthlyPremium),
      paymentEndDate: p.paymentEndDate,
      maturityDescription: p.maturityDescription,
      renewalType: p.renewalType,
      status: p.status,
      coverageCount: coverages.filter((c) => c.policyId === p.id).length,
      summary: p.aiPolicySummary
    })),
    ruleBasedAlerts: report.alerts.map((a) => ({
      severity: a.severity,
      title: a.title,
      description: a.description
    }))
  };

  return JSON.stringify(payload, null, 2);
}

async function requestReportOnce(
  ai: GoogleGenAI,
  model: string,
  promptData: string
): Promise<string> {
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `아래 보험 보장분석 집계 데이터를 바탕으로 객관적이고 실전적인 종합 리포트를 작성해 주세요.\n\n${promptData}`
          }
        ]
      }
    ],
    config: {
      systemInstruction: REPORT_SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      responseSchema: REPORT_RESPONSE_SCHEMA,
      temperature: 0.25
    }
  });

  if (!response.text) {
    throw new Error('AI 응답이 비어 있습니다.');
  }
  return response.text;
}

export async function generateAiComprehensiveReport(
  report: InsuranceAnalysisReport,
  policies: Policy[],
  coverages: CoverageItem[]
): Promise<AiComprehensiveReport> {
  const apiKey = getSavedApiKey();
  if (!apiKey) {
    throw new Error('Gemini API 키가 설정되지 않았습니다. 우측 상단 설정에서 키를 입력해 주세요.');
  }

  const primaryModel = getSavedModel();
  const ai = new GoogleGenAI({ apiKey });
  const promptData = buildSanitizedPromptPayload(report, policies, coverages);

  const retryDelaysMs = [0, 1500, 3000];
  let responseText: string | undefined;
  let actualModelUsed = primaryModel;
  let lastErrorMsg = '';

  // 1차: 선택한 기본 모델로 최대 3회 지수 백오프 재시도
  for (let attempt = 0; attempt < retryDelaysMs.length; attempt++) {
    if (retryDelaysMs[attempt] > 0) {
      await sleep(retryDelaysMs[attempt]);
    }

    try {
      responseText = await requestReportOnce(ai, primaryModel, promptData);
      actualModelUsed = primaryModel;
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

  // 2차: 일시적 혼잡(503)이 지속될 경우 대체 모델로 1회 자동 폴백
  if (!responseText && isTemporaryServerError(lastErrorMsg)) {
    const fallbacks = getFallbackModelCandidates(primaryModel);
    for (const fallbackModel of fallbacks) {
      try {
        await sleep(1000);
        responseText = await requestReportOnce(ai, fallbackModel, promptData);
        actualModelUsed = fallbackModel;
        break;
      } catch (err: unknown) {
        lastErrorMsg = err instanceof Error ? err.message : String(err);
      }
    }
  }

  if (!responseText) {
    if (lastErrorMsg.includes('404') || lastErrorMsg.includes('NOT_FOUND')) {
      throw new Error(
        `선택한 모델(${primaryModel})을 사용할 수 없습니다. 설정에서 [실시간 모델 조회]로 최신 모델을 선택해 주세요.`
      );
    }
    if (lastErrorMsg.includes('429') || lastErrorMsg.includes('RESOURCE_EXHAUSTED')) {
      throw new Error('API 분당 호출 한도(429)에 도달했습니다. 1분 정도 지난 뒤 다시 시도해 주세요.');
    }
    if (isTemporaryServerError(lastErrorMsg)) {
      throw new Error(
        '현재 Google AI 서버에 요청이 일시적으로 몰려 있습니다(503). 3회 자동 재시도 및 대체 모델 전환에도 지연이 지속되니 10~30초 후 다시 눌러주세요.'
      );
    }
    throw new Error(`AI 종합 리포트 생성 오류: ${lastErrorMsg}`);
  }

  let parsed: Omit<AiComprehensiveReport, 'generatedAt' | 'modelUsed'>;
  try {
    parsed = JSON.parse(responseText) as Omit<
      AiComprehensiveReport,
      'generatedAt' | 'modelUsed'
    >;
  } catch {
    throw new Error('AI 응답 형식을 해석하지 못했습니다. 다시 한 번 생성 버튼을 눌러주세요.');
  }

  const finalReport: AiComprehensiveReport = {
    ...parsed,
    generatedAt: new Date().toISOString(),
    modelUsed: actualModelUsed
  };

  if (report.profile.id) {
    saveCachedAiReport(report.profile.id, finalReport);
  }

  return finalReport;
}