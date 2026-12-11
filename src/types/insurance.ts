export type Gender = 'M' | 'F';

/** 표준 16대 보장 카테고리 (Canonical Category) */
export type CanonicalCategory =
  | 'indemnity'          // 실손의료비 (비례보상)
  | 'cancer_general'     // 일반암 진단비
  | 'cancer_similar'     // 유사암(소액암) 진단비
  | 'cancer_treatment'   // 항암·표적항암·방사선 치료비
  | 'brain_vascular'     // 뇌혈관질환 진단비
  | 'heart_ischemic'     // 허혈성심장질환 진단비
  | 'surgery_disease'    // 질병수술비 (1~5종 포함)
  | 'surgery_injury'     // 상해수술비 (1~5종 포함)
  | 'disability_disease' // 질병후유장해 (3% 이상)
  | 'disability_injury'  // 상해후유장해 (3% 이상)
  | 'death_disease'      // 질병사망
  | 'death_injury'       // 상해사망
  | 'driver'             // 운전자 핵심 특약 (형사합의·벌금·변호사)
  | 'liability'          // 가족일상생활배상책임 (비례보상)
  | 'dementia_care'      // 치매·간병인 지원
  | 'other';             // 기타 (입원일당·치아·화재 등)

/** 보장 범위 등급 (Scope Tier) */
export type ScopeTier = 'broad' | 'medium' | 'narrow' | 'na';

/** 갱신 유형 */
export type RenewalType = 'non_renewable' | 'renewable' | 'mixed';

/** 계약 상태 */
export type PolicyStatus = 'active' | 'paid_up' | 'expired';

/** 추천 우선순위 */
export type RecommendationPriority = 'essential' | 'recommended' | 'optional';

/** 건강검진 앱(health-checkup-app) 연동 위험 인자 태그 */
export type HealthRiskTag =
  | 'hypertension' // 혈압 주의
  | 'diabetes'     // 공복혈당·당화혈색소 주의
  | 'dyslipidemia' // 콜레스테롤·중성지방 주의
  | 'liver'        // 간기능(AST/ALT/γ-GTP) 주의
  | 'kidney'       // 신장기능(크레아티닌/eGFR) 주의
  | 'obesity';     // 체질량지수(BMI) 주의

export interface LinkedHealthFinding {
  tag: HealthRiskTag;
  label: string;
  evidence: string;
  affectedCategories: CanonicalCategory[];
}

export interface LinkedHealthCheckup {
  sourceFileName: string;
  importedAt: string;
  latestCheckupDate?: string;
  findings: LinkedHealthFinding[];
}

/** 1. 가족 멀티 프로필 */
export interface Profile {
  id?: number;
  name: string;
  relationship: 'self' | 'spouse' | 'parent' | 'child' | 'other';
  /** 거주 세대/가구 그룹명 (예: "우리 집", "부모님 댁" - 가구 합산 및 일배책 중복 판별 기준) */
  householdName?: string;
  birthYear: number;
  gender: Gender;
  monthlyIncome?: number; // 월 소득 (원) - 적정 보험료 5~10% 계산용
  isDriver: boolean;
  hasDependents: boolean;
  /** 사용자가 직접 수정한 항목별 권장 기준금액 (원) */
  customTargets?: Partial<Record<CanonicalCategory, number>>;
  /** 건강검진 앱 JSON 연동 위험 지표 */
  healthLink?: LinkedHealthCheckup;
  createdAt: string;
  updatedAt: string;
}

/** 2. 보험 증권 (계약 단위) */
export interface Policy {
  id?: number;
  profileId: number;
  insurer: string;
  productName: string;
  policyNumber?: string;
  insuredName?: string;
  contractDate: string;
  monthlyPremium: number;
  paymentPeriodYears: number;
  paymentEndDate: string;
  maturityDescription: string;
  renewalType: RenewalType;
  renewalCycleYears?: number;
  status: PolicyStatus;
  sourceFileName: string;
  aiPolicySummary: string;
  createdAt: string;
  updatedAt: string;
}

/** 3. 개별 특약 항목 (증권 하위 세부 담보) */
export interface CoverageItem {
  id?: number;
  policyId: number;
  profileId: number;
  originalName: string;
  category: CanonicalCategory;
  amount: number;
  scopeTier: ScopeTier;
  scopeNote?: string;
  isRenewable: boolean;
  coverageMaturity?: string;
  summary: string;
  conditions?: string;
  isEdited?: boolean;
}

/** 표준 카테고리 벤치마크 정의 */
export interface CategoryBenchmark {
  category: CanonicalCategory;
  group: '실손' | '3대 진단비' | '수술·치료' | '장해·사망' | '배상·운전' | '노후·기타';
  label: string;
  defaultTargetAmount: number;
  baseTargetAmount?: number;     // 건강검진 상향 전 기본 권장액 (취소선 비교 표시용)
  healthBoostAmount?: number;    // 건강검진 연동으로 추가 상향된 금액 (원)
  isProportional: boolean;
  hasScopeTier: boolean;
  broadScopeDesc: string;
  priority: RecommendationPriority;
  recommendationReason: string;
  healthLinkedNote?: string;
}

/** JSON 전체 백업 구조 */
export interface AppBackupData {
  version: number;
  exportedAt: string;
  profiles: Profile[];
  policies: Policy[];
  coverages: CoverageItem[];
}