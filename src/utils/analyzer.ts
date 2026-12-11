import { getProfileBenchmarks } from '../constants/benchmarks';
import type {
  CanonicalCategory,
  CategoryBenchmark,
  CoverageItem,
  Policy,
  Profile,
  RecommendationPriority,
  ScopeTier
} from '../types/insurance';

export type GapStatus =
  | 'missing'
  | 'short'
  | 'adequate'
  | 'over'
  | 'duplicate'
  | 'optional_none';

export interface EnrichedCoverageItem extends CoverageItem {
  insurer: string;
  productName: string;
}

export interface CategoryGapAnalysis {
  benchmark: CategoryBenchmark;
  currentAmount: number;
  targetAmount: number;
  gapAmount: number;
  fulfillmentRate: number;
  status: GapStatus;
  enrolledPolicyCount: number;
  bestScopeTier: ScopeTier;
  hasScopeWarning: boolean;
  scopeWarningMessage?: string;
  items: EnrichedCoverageItem[];
}

export interface PolicyPaymentSchedule {
  policy: Policy;
  isLifelongPayment: boolean;
  endYear: number | null;
  endMonth: number | null;
  remainingMonths: number | null;
  remainingTotalAmount: number | null;
  displayEndDate: string;
}

export interface PremiumTimelinePoint {
  year: number;
  label: string;
  fixedMonthlyPremium: number;
  renewableMonthlyPremium: number;     // 인상 시뮬레이션 반영 월 보험료
  baseRenewableMonthlyPremium: number; // 인상률 0% 기준 월 보험료
  inflationDeltaMonthly: number;       // 인상으로 인한 월 추가 부담액
  totalMonthlyPremium: number;
  finishingPolicies: string[];
}

export interface RecommendationAlert {
  id: string;
  severity: 'high' | 'medium' | 'info';
  type: 'missing' | 'narrow_scope' | 'duplicate' | 'over_insured' | 'renewal_risk' | 'income_ratio';
  category?: CanonicalCategory;
  priority?: RecommendationPriority;
  title: string;
  description: string;
}

export interface InsuranceAnalysisReport {
  profile: Profile;
  profileAge: number;
  activePolicyCount: number;
  paidUpPolicyCount: number;
  totalMonthlyPremium: number;
  fixedMonthlyPremium: number;
  renewableMonthlyPremium: number;
  renewablePremiumRatio: number;
  totalRemainingPayment: number;
  hasLifelongPolicies: boolean;
  incomePremiumRatio: number | null;
  overallScore: number;
  categoryAnalyses: CategoryGapAnalysis[];
  missingRecommendations: CategoryGapAnalysis[];
  alerts: RecommendationAlert[];
  policySchedules: PolicyPaymentSchedule[];
  paymentTimeline: PremiumTimelinePoint[];
}

/** 세대별 가구 합산 분석 결과 타입 */
export interface HouseholdMemberSummary {
  profile: Profile;
  householdName: string;
  age: number;
  activePolicyCount: number;
  totalMonthlyPremium: number;
  fixedMonthlyPremium: number;
  renewableMonthlyPremium: number;
  totalRemainingPayment: number;
  overallScore: number;
  highAlertCount: number;
  liabilityPolicyCount: number;
}

export interface HouseholdGroupSummary {
  householdName: string;
  members: HouseholdMemberSummary[];
  totalMonthlyPremium: number;
  fixedMonthlyPremium: number;
  renewableMonthlyPremium: number;
  totalRemainingPayment: number;
  totalActivePolicies: number;
  liabilityHolders: Array<{ memberName: string; count: number }>;
  totalLiabilityCount: number;
  hasLiabilityDuplicate: boolean; // 동일 세대 내 2건 이상일 때만 true
}

export interface HouseholdAnalysisResult {
  availableHouseholds: string[];
  selectedHousehold: string; // 'ALL' 또는 특정 세대명
  groups: HouseholdGroupSummary[];
  filteredMembers: HouseholdMemberSummary[];
  grandTotalMonthlyPremium: number;
  grandFixedMonthlyPremium: number;
  grandRenewableMonthlyPremium: number;
  grandRemainingPayment: number;
  grandActivePolicies: number;
  duplicateLiabilityHouseholds: HouseholdGroupSummary[];
}

/** 보험금 청구 빠른 검색 결과 타입 */
export interface ClaimSearchMatch {
  coverage: CoverageItem;
  policy: Policy;
  matchReason: string;
  relevanceScore: number;
}

export const DEFAULT_HOUSEHOLD_NAME = '우리 집';

export function getHouseholdLabel(profile: Profile): string {
  return profile.householdName?.trim() || DEFAULT_HOUSEHOLD_NAME;
}

const SCOPE_RANK: Record<ScopeTier, number> = {
  broad: 3,
  medium: 2,
  narrow: 1,
  na: 0
};

function parseYearMonth(dateStr?: string): { year: number; month: number } | null {
  if (!dateStr) return null;
  const match = dateStr.trim().match(/^(\d{4})[-/.](\d{1,2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 1950 || year > 2150 || month < 1 || month > 12) return null;
  return { year, month };
}

function resolvePolicyEndDate(policy: Policy): { year: number; month: number } | null {
  if (policy.paymentEndDate.includes('전기납')) return null;

  const direct = parseYearMonth(policy.paymentEndDate);
  if (direct) return direct;

  const contract = parseYearMonth(policy.contractDate);
  if (contract && policy.paymentPeriodYears > 0) {
    return {
      year: contract.year + policy.paymentPeriodYears,
      month: contract.month
    };
  }
  return null;
}

export function formatKRW(amount: number): string {
  const rounded = Math.round(amount);
  return `${rounded.toLocaleString('ko-KR')}원`;
}

export function formatManWon(amount: number): string {
  if (amount === 0) return '0원';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(Math.round(amount));

  if (abs < 10_000) {
    return `${sign}${abs.toLocaleString('ko-KR')}원`;
  }

  const totalMan = Math.round(abs / 10_000);
  const eok = Math.floor(totalMan / 10_000);
  const remainMan = totalMan % 10_000;

  if (eok > 0 && remainMan > 0) {
    return `${sign}${eok.toLocaleString('ko-KR')}억 ${remainMan.toLocaleString('ko-KR')}만 원`;
  }
  if (eok > 0) {
    return `${sign}${eok.toLocaleString('ko-KR')}억 원`;
  }
  return `${sign}${totalMan.toLocaleString('ko-KR')}만 원`;
}

/** 메인 보장분석 계산 함수 (갱신형 주기당 인상률 시뮬레이션 지원) */
export function buildInsuranceAnalysis(
  profile: Profile,
  policies: Policy[],
  coverages: CoverageItem[],
  renewalInflationPercent = 0
): InsuranceAnalysisReport {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const profileAge = currentYear - profile.birthYear;

  const validPolicies = policies.filter((p) => p.status !== 'expired');
  const activePolicies = validPolicies.filter((p) => p.status === 'active');
  const paidUpPolicies = validPolicies.filter((p) => p.status === 'paid_up');

  const validPolicyMap = new Map<number, Policy>();
  for (const p of validPolicies) {
    if (typeof p.id === 'number') {
      validPolicyMap.set(p.id, p);
    }
  }

  const coverageByCategory = new Map<CanonicalCategory, EnrichedCoverageItem[]>();
  for (const cov of coverages) {
    const parentPolicy = validPolicyMap.get(cov.policyId);
    if (!parentPolicy) continue;

    const list = coverageByCategory.get(cov.category) ?? [];
    list.push({
      ...cov,
      insurer: parentPolicy.insurer,
      productName: parentPolicy.productName
    });
    coverageByCategory.set(cov.category, list);
  }

  const benchmarks = getProfileBenchmarks(profile);
  const categoryAnalyses: CategoryGapAnalysis[] = benchmarks.map((benchmark) => {
    const items = coverageByCategory.get(benchmark.category) ?? [];
    const uniquePolicyIds = new Set(items.map((item) => item.policyId));
    const enrolledPolicyCount = uniquePolicyIds.size;

    const currentAmount =
      items.length === 0
        ? 0
        : benchmark.isProportional
          ? Math.max(...items.map((i) => i.amount))
          : items.reduce((sum, i) => sum + i.amount, 0);

    const targetAmount = benchmark.defaultTargetAmount;
    const gapAmount = currentAmount - targetAmount;
    const fulfillmentRate =
      targetAmount > 0
        ? Math.round((currentAmount / targetAmount) * 100)
        : enrolledPolicyCount > 0
          ? 100
          : 0;

    let bestScopeTier: ScopeTier = 'na';
    for (const item of items) {
      if (SCOPE_RANK[item.scopeTier] > SCOPE_RANK[bestScopeTier]) {
        bestScopeTier = item.scopeTier;
      }
    }

    let hasScopeWarning = false;
    let scopeWarningMessage: string | undefined;
    if (benchmark.hasScopeTier && items.length > 0) {
      if (bestScopeTier === 'narrow') {
        hasScopeWarning = true;
        scopeWarningMessage = `좁은 범위 담보만 보유 중입니다. 권장 범위: ${benchmark.broadScopeDesc}`;
      } else if (bestScopeTier === 'medium') {
        hasScopeWarning = true;
        scopeWarningMessage = `중간 범위 담보입니다. 더 넓은 범위(${benchmark.broadScopeDesc}) 보완을 검토하세요.`;
      }
    }

    let status: GapStatus;
    if (benchmark.isProportional && enrolledPolicyCount >= 2) {
      status = 'duplicate';
    } else if (enrolledPolicyCount === 0) {
      status =
        targetAmount > 0 || benchmark.priority === 'essential'
          ? 'missing'
          : 'optional_none';
    } else if (benchmark.isProportional) {
      status = 'adequate';
    } else if (targetAmount > 0 && currentAmount < targetAmount) {
      status = 'short';
    } else if (targetAmount > 0 && currentAmount > targetAmount * 1.3) {
      status = 'over';
    } else {
      status = 'adequate';
    }

    return {
      benchmark,
      currentAmount,
      targetAmount,
      gapAmount,
      fulfillmentRate,
      status,
      enrolledPolicyCount,
      bestScopeTier,
      hasScopeWarning,
      scopeWarningMessage,
      items
    };
  });

  // 월 보험료 집계 및 납입 만기 스케줄 계산
  let fixedMonthlyPremium = 0;
  let renewableMonthlyPremium = 0;
  let totalRemainingPayment = 0;
  let hasLifelongPolicies = false;
  let maxEndYear = currentYear + 15;

  const policySchedules: PolicyPaymentSchedule[] = activePolicies.map((policy) => {
    const end = resolvePolicyEndDate(policy);
    const isLifelongPayment = end === null;

    if (policy.renewalType === 'renewable' || isLifelongPayment) {
      renewableMonthlyPremium += policy.monthlyPremium;
    } else {
      fixedMonthlyPremium += policy.monthlyPremium;
    }

    if (isLifelongPayment) {
      hasLifelongPolicies = true;
      return {
        policy,
        isLifelongPayment: true,
        endYear: null,
        endMonth: null,
        remainingMonths: null,
        remainingTotalAmount: null,
        displayEndDate:
          policy.renewalType === 'renewable' ? '전기납 (만기까지 갱신 납입)' : '납입 종료일 미확인'
      };
    }

    if (end.year > maxEndYear) {
      maxEndYear = end.year;
    }

    const diffMonths = (end.year - currentYear) * 12 + (end.month - currentMonth);
    const remainingMonths = Math.max(0, diffMonths);
    const remainingTotalAmount = remainingMonths * policy.monthlyPremium;
    totalRemainingPayment += remainingTotalAmount;

    const displayEndDate =
      remainingMonths === 0
        ? `${end.year}년 ${end.month}월 (납입 완료 도래)`
        : `${end.year}년 ${end.month}월 (${remainingMonths}개월 남음)`;

    return {
      policy,
      isLifelongPayment: false,
      endYear: end.year,
      endMonth: end.month,
      remainingMonths,
      remainingTotalAmount,
      displayEndDate
    };
  });

  policySchedules.sort((a, b) => {
    if (a.remainingMonths === null && b.remainingMonths === null) return 0;
    if (a.remainingMonths === null) return 1;
    if (b.remainingMonths === null) return -1;
    return a.remainingMonths - b.remainingMonths;
  });

  const totalMonthlyPremium = fixedMonthlyPremium + renewableMonthlyPremium;
  const renewablePremiumRatio =
    totalMonthlyPremium > 0
      ? Math.round((renewableMonthlyPremium / totalMonthlyPremium) * 100)
      : 0;

  const incomePremiumRatio =
    profile.monthlyIncome && profile.monthlyIncome > 0
      ? Number(((totalMonthlyPremium / profile.monthlyIncome) * 100).toFixed(1))
      : null;

  // 연도별 월 보험료 추이 타임라인 (갱신 인상 복리 시뮬레이션 포함)
  const timelineEndYear = Math.min(currentYear + 25, maxEndYear + 1);
  const safeInflationRate = Math.max(0, renewalInflationPercent) / 100;
  const paymentTimeline: PremiumTimelinePoint[] = [];

  for (let year = currentYear; year <= timelineEndYear; year++) {
    let yearFixed = 0;
    let yearBaseRenewable = 0;
    let yearProjectedRenewable = 0;
    const finishingPolicies: string[] = [];
    const yearsAhead = year - currentYear;

    for (const sched of policySchedules) {
      const { policy, isLifelongPayment, endYear, endMonth, remainingMonths } = sched;
      const cycle =
        policy.renewalCycleYears && policy.renewalCycleYears > 0
          ? policy.renewalCycleYears
          : 5;
      const renewalSteps = Math.floor(yearsAhead / cycle);
      const inflationMultiplier =
        safeInflationRate > 0 ? Math.pow(1 + safeInflationRate, renewalSteps) : 1;

      if (isLifelongPayment) {
        yearBaseRenewable += policy.monthlyPremium;
        yearProjectedRenewable += Math.round(policy.monthlyPremium * inflationMultiplier);
        continue;
      }

      if (endYear === null || (remainingMonths !== null && remainingMonths === 0 && year > currentYear)) {
        continue;
      }

      if (endYear === year) {
        finishingPolicies.push(`${policy.insurer} ${policy.productName} (${endMonth}월 완납)`);
      }

      if (year <= endYear) {
        if (policy.renewalType === 'renewable') {
          yearBaseRenewable += policy.monthlyPremium;
          yearProjectedRenewable += Math.round(policy.monthlyPremium * inflationMultiplier);
        } else {
          yearFixed += policy.monthlyPremium;
        }
      }
    }

    paymentTimeline.push({
      year,
      label: `${year}년`,
      fixedMonthlyPremium: yearFixed,
      renewableMonthlyPremium: yearProjectedRenewable,
      baseRenewableMonthlyPremium: yearBaseRenewable,
      inflationDeltaMonthly: Math.max(0, yearProjectedRenewable - yearBaseRenewable),
      totalMonthlyPremium: yearFixed + yearProjectedRenewable,
      finishingPolicies
    });
  }

  // 종합 경고 생성
  const alerts: RecommendationAlert[] = [];

  for (const item of categoryAnalyses) {
    const { benchmark, status, gapAmount, hasScopeWarning, scopeWarningMessage, enrolledPolicyCount } =
      item;

    if (status === 'duplicate') {
      alerts.push({
        id: `dup-${benchmark.category}`,
        severity: 'high',
        type: 'duplicate',
        category: benchmark.category,
        priority: benchmark.priority,
        title: `${benchmark.label} 중복 가입 감지 (${enrolledPolicyCount}개 증권)`,
        description:
          '비례보상 담보는 여러 증권에 가입해도 실제 손해액 이상 보상되지 않습니다. 불필요한 보험료 절감을 위해 1건만 남기고 정리 검토를 권장합니다.'
      });
    } else if (status === 'missing' && benchmark.priority !== 'optional') {
      alerts.push({
        id: `miss-${benchmark.category}`,
        severity: benchmark.priority === 'essential' ? 'high' : 'medium',
        type: 'missing',
        category: benchmark.category,
        priority: benchmark.priority,
        title: `[누락] ${benchmark.label} 미가입`,
        description: `${benchmark.recommendationReason} (권장 기준: ${formatManWon(benchmark.defaultTargetAmount)})`
      });
    } else if (status === 'over') {
      alerts.push({
        id: `over-${benchmark.category}`,
        severity: 'info',
        type: 'over_insured',
        category: benchmark.category,
        priority: benchmark.priority,
        title: `${benchmark.label} 권장 대비 초과 (+${formatManWon(gapAmount)})`,
        description: `권장 금액(${formatManWon(benchmark.defaultTargetAmount)})보다 30% 이상 높게 설정되어 있습니다. 월 보험료 부담이 크다면 감액(리모델링) 후보로 검토하세요.`
      });
    }

    if (hasScopeWarning && scopeWarningMessage) {
      alerts.push({
        id: `scope-${benchmark.category}`,
        severity: item.bestScopeTier === 'narrow' ? 'high' : 'medium',
        type: 'narrow_scope',
        category: benchmark.category,
        priority: benchmark.priority,
        title: `${benchmark.label} 보장 범위 협소 주의`,
        description: scopeWarningMessage
      });
    }
  }

  if (renewablePremiumRatio >= 40 && totalMonthlyPremium > 0) {
    alerts.push({
      id: 'renewal-risk',
      severity: 'medium',
      type: 'renewal_risk',
      title: `갱신형·전기납 보험료 비중 높음 (${renewablePremiumRatio}%)`,
      description:
        '갱신 주기가 도래할수록 연령 증가에 따라 보험료가 급등할 수 있습니다. 납입 만기 탭의 인상 시뮬레이터로 10~20년 뒤 부담을 미리 점검하세요.'
    });
  }

  if (incomePremiumRatio !== null && incomePremiumRatio > 10) {
    alerts.push({
      id: 'income-ratio-high',
      severity: 'high',
      type: 'income_ratio',
      title: `월 소득 대비 보험료 비중 초과 (${incomePremiumRatio}%)`,
      description:
        '일반적인 적정 보험료 수준(월 소득의 5~10%)을 초과했습니다. 중복·과잉 담보 또는 저축성 특약 비중을 점검해 고정 지출을 낮추세요.'
    });
  }

  const severityWeight = { high: 0, medium: 1, info: 2 };
  alerts.sort((a, b) => severityWeight[a.severity] - severityWeight[b.severity]);

  const scoredCategories = categoryAnalyses.filter(
    (c) => c.benchmark.priority !== 'optional' && c.targetAmount > 0
  );
  const overallScore =
    scoredCategories.length === 0
      ? 0
      : Math.round(
          scoredCategories.reduce((acc, c) => {
            const cappedRate = Math.min(100, c.fulfillmentRate);
            const scopePenalty = c.bestScopeTier === 'narrow' ? 20 : c.bestScopeTier === 'medium' ? 10 : 0;
            return acc + Math.max(0, cappedRate - scopePenalty);
          }, 0) / scoredCategories.length
        );

  const missingRecommendations = categoryAnalyses.filter(
    (c) => c.status === 'missing' && c.benchmark.priority !== 'optional'
  );

  return {
    profile,
    profileAge,
    activePolicyCount: activePolicies.length,
    paidUpPolicyCount: paidUpPolicies.length,
    totalMonthlyPremium,
    fixedMonthlyPremium,
    renewableMonthlyPremium,
    renewablePremiumRatio,
    totalRemainingPayment,
    hasLifelongPolicies,
    incomePremiumRatio,
    overallScore,
    categoryAnalyses,
    missingRecommendations,
    alerts,
    policySchedules,
    paymentTimeline
  };
}

/** 1번 확장 기능: 세대 분리형 가구 합산 대시보드 계산 (동일 세대 내 일배책 중복만 판별) */
export function buildHouseholdAnalysis(
  profiles: Profile[],
  allPolicies: Policy[],
  allCoverages: CoverageItem[],
  selectedHousehold: string = 'ALL'
): HouseholdAnalysisResult {
  const memberSummaries: HouseholdMemberSummary[] = profiles.map((profile) => {
    const pid = profile.id ?? -1;
    const pPolicies = allPolicies.filter((p) => p.profileId === pid);
    const pCoverages = allCoverages.filter((c) => c.profileId === pid);
    const report = buildInsuranceAnalysis(profile, pPolicies, pCoverages);

    const liabilityAnalysis = report.categoryAnalyses.find(
      (c) => c.benchmark.category === 'liability'
    );

    return {
      profile,
      householdName: getHouseholdLabel(profile),
      age: report.profileAge,
      activePolicyCount: report.activePolicyCount,
      totalMonthlyPremium: report.totalMonthlyPremium,
      fixedMonthlyPremium: report.fixedMonthlyPremium,
      renewableMonthlyPremium: report.renewableMonthlyPremium,
      totalRemainingPayment: report.totalRemainingPayment,
      overallScore: report.overallScore,
      highAlertCount: report.alerts.filter((a) => a.severity === 'high').length,
      liabilityPolicyCount: liabilityAnalysis?.enrolledPolicyCount ?? 0
    };
  });

  // 세대(가구)별 그룹화
  const groupMap = new Map<string, HouseholdMemberSummary[]>();
  for (const m of memberSummaries) {
    const list = groupMap.get(m.householdName) ?? [];
    list.push(m);
    groupMap.set(m.householdName, list);
  }

  const allGroups: HouseholdGroupSummary[] = Array.from(groupMap.entries()).map(
    ([householdName, members]) => {
      const liabilityHolders = members
        .filter((m) => m.liabilityPolicyCount > 0)
        .map((m) => ({ memberName: m.profile.name, count: m.liabilityPolicyCount }));
      const totalLiabilityCount = liabilityHolders.reduce((sum, h) => sum + h.count, 0);

      return {
        householdName,
        members,
        totalMonthlyPremium: members.reduce((s, m) => s + m.totalMonthlyPremium, 0),
        fixedMonthlyPremium: members.reduce((s, m) => s + m.fixedMonthlyPremium, 0),
        renewableMonthlyPremium: members.reduce((s, m) => s + m.renewableMonthlyPremium, 0),
        totalRemainingPayment: members.reduce((s, m) => s + m.totalRemainingPayment, 0),
        totalActivePolicies: members.reduce((s, m) => s + m.activePolicyCount, 0),
        liabilityHolders,
        totalLiabilityCount,
        // 핵심: 같은 집(householdName) 안에서만 2건 이상일 때 중복으로 판정
        hasLiabilityDuplicate: totalLiabilityCount >= 2
      };
    }
  );

  const availableHouseholds = allGroups.map((g) => g.householdName);
  const effectiveSelected =
    selectedHousehold === 'ALL' || availableHouseholds.includes(selectedHousehold)
      ? selectedHousehold
      : 'ALL';

  const visibleGroups =
    effectiveSelected === 'ALL'
      ? allGroups
      : allGroups.filter((g) => g.householdName === effectiveSelected);

  const filteredMembers = visibleGroups.flatMap((g) => g.members);

  return {
    availableHouseholds,
    selectedHousehold: effectiveSelected,
    groups: visibleGroups,
    filteredMembers,
    grandTotalMonthlyPremium: visibleGroups.reduce((s, g) => s + g.totalMonthlyPremium, 0),
    grandFixedMonthlyPremium: visibleGroups.reduce((s, g) => s + g.fixedMonthlyPremium, 0),
    grandRenewableMonthlyPremium: visibleGroups.reduce((s, g) => s + g.renewableMonthlyPremium, 0),
    grandRemainingPayment: visibleGroups.reduce((s, g) => s + g.totalRemainingPayment, 0),
    grandActivePolicies: visibleGroups.reduce((s, g) => s + g.totalActivePolicies, 0),
    duplicateLiabilityHouseholds: visibleGroups.filter((g) => g.hasLiabilityDuplicate)
  };
}

/** 2번 확장 기능: 보험금 청구 빠른 검색기 유의어 매핑 사전 */
interface ClaimSynonymRule {
  triggers: string[];
  categories: CanonicalCategory[];
  textTokens: string[];
  reasonLabel: string;
}

const CLAIM_SYNONYM_RULES: ClaimSynonymRule[] = [
  {
    triggers: ['용종', '내시경', '대장', '위내시경', '폴립', '제자리암'],
    categories: ['surgery_disease', 'indemnity', 'cancer_similar'],
    textTokens: ['용종', '폴립', '수술', '1~5종', '1-5종', '종수술', '유사암', '제자리암', '실손'],
    reasonLabel: '용종·내시경 절제술 청구 연관 담보'
  },
  {
    triggers: ['골절', '깁스', '부목', '인대', '화상', '타박', '낙상', '자전거사고'],
    categories: ['surgery_injury', 'disability_injury', 'indemnity'],
    textTokens: ['골절', '깁스', '부목', '화상', '상해', '실손', '응급'],
    reasonLabel: '골절·상해 사고 청구 연관 담보'
  },
  {
    triggers: ['도수', '도수치료', 'mri', '체외충격파', '비급여', '통원', '입원', '감기', '병원비'],
    categories: ['indemnity'],
    textTokens: ['실손', '비급여', '도수', '자기공명', 'mri', '통원', '입원'],
    reasonLabel: '실손의료비·비급여 청구 연관 담보'
  },
  {
    triggers: ['백내장', '디스크', '관절', '인공관절', '치질', '하지정맥', '수술'],
    categories: ['surgery_disease', 'disability_disease', 'indemnity'],
    textTokens: ['수술', '1~5종', '질병수술', '후유장해', '실손'],
    reasonLabel: '다빈도 질병 수술 청구 연관 담보'
  },
  {
    triggers: ['치아', '임플란트', '크라운', '충치', '치과', '신경치료'],
    categories: ['other', 'indemnity'],
    textTokens: ['치아', '치과', '보철', '보존', '임플란트', '크라운', '실손'],
    reasonLabel: '치과 치료 청구 연관 담보'
  },
  {
    triggers: ['누수', '아랫집', '반려견', '강아지', '물림', '파손', '배상', '일배책'],
    categories: ['liability'],
    textTokens: ['배상책임', '일상생활', '가족일상'],
    reasonLabel: '일상생활배상책임 청구 연관 담보'
  },
  {
    triggers: ['교통사고', '운전', '형사합의', '변호사', '벌금', '중과실', '스쿨존'],
    categories: ['driver', 'surgery_injury'],
    textTokens: ['교통사고', '운전자', '변호사', '벌금', '처리지원금', '부상치료'],
    reasonLabel: '운전자 형사·행정 책임 연관 담보'
  },
  {
    triggers: ['암', '갑상선', '항암', '표적', '방사선', '유방암', '전립선'],
    categories: ['cancer_general', 'cancer_similar', 'cancer_treatment', 'surgery_disease'],
    textTokens: ['암', '항암', '표적', '방사선', '갑상선', '유사암'],
    reasonLabel: '암 진단·항암 치료 청구 연관 담보'
  },
  {
    triggers: ['뇌', '뇌졸중', '뇌출혈', '뇌경색', '심장', '협심증', '심근경색', '스텐트'],
    categories: ['brain_vascular', 'heart_ischemic', 'surgery_disease'],
    textTokens: ['뇌혈관', '뇌졸중', '뇌출혈', '뇌경색', '허혈성', '심근경색', '협심증', '혈관'],
    reasonLabel: '심뇌혈관 진단·시술 청구 연관 담보'
  },
  {
    triggers: ['치매', '간병', '요양', '간병인'],
    categories: ['dementia_care', 'disability_disease'],
    textTokens: ['치매', '간병', '장기요양', '후유장해'],
    reasonLabel: '치매·간병인 지원 연관 담보'
  }
];

/** 증상·치료 키워드로 청구 가능한 보유 특약 검색 */
export function searchClaimableCoverages(
  rawQuery: string,
  policies: Policy[],
  coverages: CoverageItem[]
): ClaimSearchMatch[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];

  const validPolicyMap = new Map<number, Policy>();
  for (const p of policies) {
    if (p.status !== 'expired' && typeof p.id === 'number') {
      validPolicyMap.set(p.id, p);
    }
  }

  const matchedRules = CLAIM_SYNONYM_RULES.filter((rule) =>
    rule.triggers.some((t) => query.includes(t) || t.includes(query))
  );

  const results: ClaimSearchMatch[] = [];

  for (const cov of coverages) {
    const policy = validPolicyMap.get(cov.policyId);
    if (!policy) continue;

    const haystack = [
      cov.originalName,
      cov.summary,
      cov.scopeNote ?? '',
      cov.conditions ?? '',
      policy.insurer,
      policy.productName
    ]
      .join(' ')
      .toLowerCase();

    let score = 0;
    let reason = '';

    // 1. 직접 키워드 일치 (최우선)
    if (cov.originalName.toLowerCase().includes(query)) {
      score += 100;
      reason = '특약명 직접 일치';
    } else if (haystack.includes(query)) {
      score += 75;
      reason = '보장 내용·조건 일치';
    }

    // 2. 유의어·카테고리 연관 매칭
    for (const rule of matchedRules) {
      if (rule.categories.includes(cov.category)) {
        score += 50;
        if (!reason) reason = rule.reasonLabel;
      }
      if (rule.textTokens.some((token) => haystack.includes(token))) {
        score += 25;
        if (!reason) reason = rule.reasonLabel;
      }
    }

    if (score > 0) {
      results.push({
        coverage: cov,
        policy,
        matchReason: reason || '연관 담보',
        relevanceScore: score
      });
    }
  }

  results.sort(
    (a, b) => b.relevanceScore - a.relevanceScore || b.coverage.amount - a.coverage.amount
  );

  return results;
}