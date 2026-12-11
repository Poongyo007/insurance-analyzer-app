const API_KEY_STORAGE = 'insurance_analyzer_gemini_api_key';
const MODEL_STORAGE = 'insurance_analyzer_gemini_model';

export type GeminiModelId = string;

export const DEFAULT_GEMINI_MODEL: GeminiModelId = 'gemini-3.5-flash-lite';

export interface GeminiModelOption {
  id: string;
  displayName: string;
  description?: string;
}

/** 실시간 조회 전 기본 표시 프리셋 */
export const FALLBACK_MODEL_OPTIONS: GeminiModelOption[] = [
  {
    id: 'gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash-Lite (권장)',
    description: '빠른 속도 · 다중 PDF 분석 최적화'
  },
  {
    id: 'gemini-3.5-flash',
    displayName: 'Gemini 3.5 Flash',
    description: '균형 잡힌 정확도와 처리 속도'
  },
  {
    id: 'gemini-3.5-pro',
    displayName: 'Gemini 3.5 Pro',
    description: '복잡한 구형·다중 특약 정밀 분석용'
  }
];

/** 중단된 구형 모델 자동 마이그레이션 대상 */
const DEPRECATED_MODELS = new Set(['gemini-2.5-flash', 'gemini-2.5-pro']);

export function getSavedApiKey(): string {
  return localStorage.getItem(API_KEY_STORAGE)?.trim() ?? '';
}

export function saveApiKey(key: string): void {
  const trimmed = key.trim();
  if (!trimmed) {
    localStorage.removeItem(API_KEY_STORAGE);
  } else {
    localStorage.setItem(API_KEY_STORAGE, trimmed);
  }
}

export function getSavedModel(): GeminiModelId {
  const saved = localStorage.getItem(MODEL_STORAGE)?.trim();
  if (!saved || DEPRECATED_MODELS.has(saved)) {
    localStorage.setItem(MODEL_STORAGE, DEFAULT_GEMINI_MODEL);
    return DEFAULT_GEMINI_MODEL;
  }
  return saved;
}

export function saveModel(model: GeminiModelId): void {
  const trimmed = model.trim() || DEFAULT_GEMINI_MODEL;
  localStorage.setItem(MODEL_STORAGE, trimmed);
}

interface RawGeminiModelItem {
  name: string;
  displayName?: string;
  description?: string;
  supportedGenerationMethods?: string[];
}

/** 현재 API 키로 실제 호출 가능한 Gemini 모델 목록을 실시간 조회 */
export async function fetchAvailableGeminiModels(
  apiKey: string
): Promise<GeminiModelOption[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('먼저 Gemini API 키를 입력해 주세요.');
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cleanKey)}`
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`모델 목록 조회 실패 (${res.status}): ${errText.slice(0, 160)}`);
  }

  const json = (await res.json()) as { models?: RawGeminiModelItem[] };
  const rawList = json.models ?? [];

  const filtered = rawList
    .filter((m) => {
      const id = m.name.replace(/^models\//, '');
      const supportsGenerate = m.supportedGenerationMethods?.includes('generateContent');
      const isGeminiTextMultimodal =
        id.startsWith('gemini-') &&
        !id.includes('embedding') &&
        !id.includes('imagen') &&
        !id.includes('veo') &&
        !id.includes('tts') &&
        !id.includes('audio');
      return Boolean(supportsGenerate && isGeminiTextMultimodal);
    })
    .map((m) => {
      const id = m.name.replace(/^models\//, '');
      return {
        id,
        displayName: m.displayName ? `${m.displayName} (${id})` : id,
        description: m.description
      };
    });

  // 최신 버전(3.5 -> 3.0 -> 기타) 및 flash-lite 우선 정렬
  filtered.sort((a, b) => {
    const score = (id: string) => {
      if (id === DEFAULT_GEMINI_MODEL) return 1000;
      if (id.includes('gemini-3.5')) return 900;
      if (id.includes('gemini-3')) return 800;
      if (id.includes('flash-lite')) return 700;
      if (id.includes('flash')) return 600;
      return 100;
    };
    return score(b.id) - score(a.id) || a.id.localeCompare(b.id);
  });

  return filtered.length > 0 ? filtered : FALLBACK_MODEL_OPTIONS;
}