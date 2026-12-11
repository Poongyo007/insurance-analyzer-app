import type { CanonicalCategory, CategoryBenchmark, Profile } from '../types/insurance';

const MAN = 10_000;

export const BASE_BENCHMARKS: CategoryBenchmark[] = [
  {
    category: 'indemnity',
    group: '실손',
    label: '실손의료비',
    defaultTargetAmount: 5_000 * MAN,
    isProportional: true,
    hasScopeTier: false,
    broadScopeDesc: '질병·상해 입원/통원 실비 (중복 가입 시 비례보상)',
    priority: 'essential',
    recommendationReason: '모든 병원비 방어의 최우선 기본 담보입니다.'
  },
  {
    category: 'cancer_general',
    group: '3대 진단비',
    label: '일반암 진단비',
    defaultTargetAmount: 5_000 * MAN,
    isProportional: false,
    hasScopeTier: true,
    broadScopeDesc: '유방암·전립선암 등 남녀생식기암이 일반암에 포함되는 넓은 범위',
    priority: 'essential',
    recommendationReason: '치료비 및 1~2년 소득 공백 방어를 위한 핵심 진단비입니다.'
  },
  {
    category: 'cancer_similar',
    group: '3대 진단비',
    label: '유사암 진단비',
    defaultTargetAmount: 1_000 * MAN,
    isProportional: false,
    hasScopeTier: false,
    broadScopeDesc: '갑상선암·기타피부암·제자리암·경계성종양 포함',
    priority: 'essential',
    recommendationReason: '발병률이 높은 갑상선암·제자리암 대비용입니다.'
  },
  {
    category: 'cancer_treatment',
    group: '수술·치료',
    label: '항암·표적항암 치료비',
    defaultTargetAmount: 3_000 * MAN,
    isProportional: false,
    hasScopeTier: true,
    broadScopeDesc: '표적항암약물·항암방사선·중입자 등 비급여 신의료기술 포함',
    priority: 'recommended',
    recommendationReason: '비급여 고액 표적항암제 비용 부담을 줄여줍니다.'
  },
  {
    category: 'brain_vascular',
    group: '3대 진단비',
    label: '뇌혈관질환 진단비',
    defaultTargetAmount: 2_000 * MAN,
    isProportional: false,
    hasScopeTier: true,
    broadScopeDesc: '뇌혈관질환 전체(I60~I69) > 뇌졸중 > 뇌출혈 순으로 넓음',
    priority: 'essential',
    recommendationReason: '뇌경색·뇌동맥류까지 보장하는 I60~I69 범위 확보가 핵심입니다.'
  },
  {
    category: 'heart_ischemic',
    group: '3대 진단비',
    label: '허혈성심장질환 진단비',
    defaultTargetAmount: 2_000 * MAN,
    isProportional: false,
    hasScopeTier: true,
    broadScopeDesc: '허혈성심장질환(I20~I25, 협심증 포함) > 급성심근경색',
    priority: 'essential',
    recommendationReason: '발병 빈도가 높은 협심증(I20)까지 보장받기 위해 필수입니다.'
  },
  {
    category: 'surgery_disease',
    group: '수술·치료',
    label: '질병수술비 (1~5종)',
    defaultTargetAmount: 500 * MAN,
    isProportional: false,
    hasScopeTier: true,
    broadScopeDesc: '질병수술비 + 1~5종 수술비 조합 (다빈도 용종·백내장·관절 포함)',
    priority: 'recommended',
    recommendationReason: '진단비에 해당하지 않는 다빈도 질환 수술 시 반복 보장이 가능합니다.'
  },
  {
    category: 'surgery_injury',
    group: '수술·치료',
    label: '상해수술비 (1~5종)',
    defaultTargetAmount: 500 * MAN,
    isProportional: false,
    hasScopeTier: false,
    broadScopeDesc: '상해수술비 + 골절진단/수술 포함',
    priority: 'recommended',
    recommendationReason: '일상·야외활동·운동 중 사고 수술 시 정액 보장을 제공합니다.'
  },
  {
    category: 'disability_disease',
    group: '장해·사망',
    label: '질병후유장해 (3% 이상)',
    defaultTargetAmount: 3_000 * MAN,
    isProportional: false,
    hasScopeTier: true,
    broadScopeDesc: '장해지급률 3%~100% (80% 이상 단독은 수령 확률 매우 낮음)',
    priority: 'recommended',
    recommendationReason: '디스크·인공관절·치매 등 경증 장해부터 누적 보장이 가능합니다.'
  },
  {
    category: 'disability_injury',
    group: '장해·사망',
    label: '상해후유장해 (3% 이상)',
    defaultTargetAmount: 5_000 * MAN,
    isProportional: false,
    hasScopeTier: true,
    broadScopeDesc: '장해지급률 3%~100% 보장',
    priority: 'recommended',
    recommendationReason: '사고로 인한 영구 장해 시 소득 상실을 보전합니다.'
  },
  {
    category: 'death_disease',
    group: '장해·사망',
    label: '질병사망',
    defaultTargetAmount: 0,
    isProportional: false,
    hasScopeTier: false,
    broadScopeDesc: '정기보험 형태 추천 (종신보험 과다 지출 주의)',
    priority: 'optional',
    recommendationReason: '부양가족이 있는 경제활동기 가장에게만 선택적으로 권장합니다.'
  },
  {
    category: 'death_injury',
    group: '장해·사망',
    label: '상해사망',
    defaultTargetAmount: 10_000 * MAN,
    isProportional: false,
    hasScopeTier: false,
    broadScopeDesc: '기본계약 연동 시 과도한 의무가입 금액 여부 확인',
    priority: 'optional',
    recommendationReason: '보통 종합보험 기본계약에 저렴하게 포함되어 있습니다.'
  },
  {
    category: 'driver',
    group: '배상·운전',
    label: '운전자 핵심 특약',
    defaultTargetAmount: 20_000 * MAN,
    isProportional: true,
    hasScopeTier: true,
    broadScopeDesc: '교통사고처리지원금(2억) + 변호사선임비(경찰조사 포함) + 벌금',
    priority: 'optional',
    recommendationReason: '자동차보험이 보상하지 않는 형사적 책임(12대 중과실 등)을 대비합니다.'
  },
  {
    category: 'liability',
    group: '배상·운전',
    label: '가족일상생활배상책임',
    defaultTargetAmount: 10_000 * MAN,
    isProportional: true,
    hasScopeTier: false,
    broadScopeDesc: '1억 원 한도 (누수·반려견·자전거 사고 등, 동일 세대 내 1건이면 충분)',
    priority: 'essential',
    recommendationReason: '월 1천 원 미만으로 누수·대물·대인 배상 리스크를 방어하는 가성비 필수 특약입니다.'
  },
  {
    category: 'dementia_care',
    group: '노후·기타',
    label: '치매·간병인 지원',
    defaultTargetAmount: 2_000 * MAN,
    isProportional: false,
    hasScopeTier: true,
    broadScopeDesc: '경도치매(CDR 1점) 이상 진단비 또는 간병인 사용일당',
    priority: 'optional',
    recommendationReason: '고령기 장기 간병비 리스크에 대비하는 담보입니다.'
  },
  {
    category: 'other',
    group: '노후·기타',
    label: '기타 특약',
    defaultTargetAmount: 0,
    isProportional: false,
    hasScopeTier: false,
    broadScopeDesc: '입원일당·치아·화재 등 보조 담보',
    priority: 'optional',
    recommendationReason: '핵심 담보 충족 후 여유 예산 내에서 선택적으로 유지하세요.'
  }
];

export function getProfileBenchmarks(profile: Profile): CategoryBenchmark[] {
  const currentYear = new Date().getFullYear();
  const age = currentYear - profile.birthYear;
  const healthFindings = profile.healthLink?.findings ?? [];

  return BASE_BENCHMARKS.map((base) => {
    const item: CategoryBenchmark = { ...base };

    // 1. 연령대별 조정
    if (age >= 40) {
      if (item.category === 'brain_vascular' || item.category === 'heart_ischemic') {
        item.defaultTargetAmount = 3_000 * MAN;
        item.recommendationReason = `${age}세 이상은 심뇌혈관 질환 발병률이 급증하는 시기로 3,000만 원 이상 확보를 권장합니다.`;
      }
      if (item.category === 'cancer_treatment') {
        item.priority = 'essential';
      }
    }

    if (age >= 50 && item.category === 'dementia_care') {
      item.priority = 'recommended';
      item.recommendationReason =
        '50대 이후에는 간병인 사용일당 및 경도치매(CDR 1점) 보장을 미리 점검할 시기입니다.';
    }

    // 2. 성별 특화 조정
    if (profile.gender === 'F' && item.category === 'cancer_similar') {
      item.defaultTargetAmount = 2_000 * MAN;
      item.recommendationReason =
        '여성은 갑상선암·제자리암 발병 비중이 높아 유사암 진단비를 2,000만 원 이상 권장합니다.';
    }
    if (profile.gender === 'M' && age >= 35 && item.category === 'heart_ischemic') {
      item.recommendationReason =
        '30~50대 남성은 협심증·심근경색 발병 위험이 높아 허혈성심장질환(I20~I25) 범위 확보가 필수입니다.';
    }

    // 3. 운전 여부 반영
    if (item.category === 'driver') {
      if (profile.isDriver) {
        item.priority = 'essential';
      } else {
        item.defaultTargetAmount = 0;
        item.priority = 'optional';
        item.recommendationReason = '비운전자 프로필이므로 운전자 특약은 불필요합니다.';
      }
    }

    // 4. 부양가족 유무 반영
    if (item.category === 'death_disease' && profile.hasDependents && age < 60) {
      item.defaultTargetAmount = 10_000 * MAN;
      item.priority = 'recommended';
      item.recommendationReason =
        '부양가족이 있는 경제활동기에는 저렴한 정기보험(사망 1억 원 수준) 확보를 고려하세요.';
    }

    // 5. 건강검진 앱 JSON 연동 위험 인자 반영 (상향 전/후 금액 기록)
    const baseBeforeHealth = item.defaultTargetAmount;
    const matchedFindings = healthFindings.filter((f) =>
      f.affectedCategories.includes(item.category)
    );
    if (matchedFindings.length > 0 && !item.isProportional) {
      const evidences = matchedFindings.map((f) => `${f.label}(${f.evidence})`).join(', ');
      if (item.category === 'brain_vascular' || item.category === 'heart_ischemic') {
        item.defaultTargetAmount = Math.max(item.defaultTargetAmount, 3_000 * MAN) + 1_000 * MAN;
        item.priority = 'essential';
      } else if (item.category === 'cancer_general') {
        item.defaultTargetAmount = Math.min(6_000 * MAN, item.defaultTargetAmount + 1_000 * MAN);
      } else if (item.category === 'surgery_disease') {
        item.defaultTargetAmount = Math.max(item.defaultTargetAmount, 1_000 * MAN);
        item.priority = 'essential';
      } else if (item.category === 'disability_disease') {
        item.defaultTargetAmount = Math.max(item.defaultTargetAmount, 5_000 * MAN);
        item.priority = 'essential';
      }

      const boost = item.defaultTargetAmount - baseBeforeHealth;
      if (boost > 0) {
        item.baseTargetAmount = baseBeforeHealth;
        item.healthBoostAmount = boost;
      }
      item.healthLinkedNote = `건강검진 연동 상향: ${evidences}`;
      item.recommendationReason = `${item.recommendationReason} [${item.healthLinkedNote}]`;
    }

    // 6. 사용자 커스텀 목표 금액 최우선 오버라이드
    const customAmount = profile.customTargets?.[item.category];
    if (typeof customAmount === 'number') {
      item.defaultTargetAmount = customAmount;
      item.healthBoostAmount = undefined;
      item.baseTargetAmount = undefined;
    }

    return item;
  });
}

export const CATEGORY_MAP: Record<CanonicalCategory, CategoryBenchmark> =
  Object.fromEntries(BASE_BENCHMARKS.map((b) => [b.category, b])) as Record<
    CanonicalCategory,
    CategoryBenchmark
  >;