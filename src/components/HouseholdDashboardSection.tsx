import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Home,
  Users,
  Wallet
} from 'lucide-react';
import type { CoverageItem, Policy, Profile } from '../types/insurance';
import {
  buildHouseholdAnalysis,
  formatKRW,
  formatManWon
} from '../utils/analyzer';

interface HouseholdDashboardSectionProps {
  profiles: Profile[];
  allPolicies: Policy[];
  allCoverages: CoverageItem[];
  onSelectProfile: (profileId: number) => void;
}

const RELATION_LABEL: Record<Profile['relationship'], string> = {
  self: '본인',
  spouse: '배우자',
  parent: '부모님',
  child: '자녀',
  other: '기타 가족'
};

export function HouseholdDashboardSection({
  profiles,
  allPolicies,
  allCoverages,
  onSelectProfile
}: HouseholdDashboardSectionProps) {
  const [selectedHousehold, setSelectedHousehold] = useState<string>('ALL');

  const analysis = useMemo(
    () =>
      buildHouseholdAnalysis(
        profiles,
        allPolicies,
        allCoverages,
        selectedHousehold
      ),
    [profiles, allPolicies, allCoverages, selectedHousehold]
  );

  const renewableRatio =
    analysis.grandTotalMonthlyPremium > 0
      ? Math.round(
          (analysis.grandRenewableMonthlyPremium /
            analysis.grandTotalMonthlyPremium) *
            100
        )
      : 0;

  return (
    <section className="space-y-5">
      {/* 1. 세대(거주지) 선택 필터 바 */}
      <div className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Home className="h-5 w-5 text-brand-700" />
              <h2 className="text-base font-bold text-stone-900">
                세대(거주지)별 가구 합산 대시보드
              </h2>
            </div>
            <p className="mt-1 text-xs text-stone-500">
              거주지가 다른 가족(예: 우리 집 vs 부모님 댁)이 섞이지 않도록 세대별로 분리 집계하며,
              일상생활배상책임 중복도 <strong>동일 세대 내부</strong>에서만 판별합니다.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedHousehold('ALL')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                analysis.selectedHousehold === 'ALL'
                  ? 'bg-brand-900 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              전체 세대 ({analysis.availableHouseholds.length})
            </button>
            {analysis.availableHouseholds.map((house) => (
              <button
                key={house}
                type="button"
                onClick={() => setSelectedHousehold(house)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  analysis.selectedHousehold === house
                    ? 'bg-brand-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {house}
              </button>
            ))}
          </div>
        </div>

        {/* 선택 세대 합산 KPI 요약 */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-brand-900 p-4 text-white">
            <div className="flex items-center justify-between text-xs text-brand-100">
              <span>
                {analysis.selectedHousehold === 'ALL'
                  ? '전체 세대 월 보험료 합계'
                  : `[${analysis.selectedHousehold}] 월 보험료 합계`}
              </span>
              <Wallet className="h-4 w-4 text-gold-500" />
            </div>
            <p className="mt-1.5 text-xl font-extrabold">
              {formatKRW(analysis.grandTotalMonthlyPremium)}
            </p>
            <p className="mt-1 text-[11px] text-brand-100/90">
              비갱신 {formatKRW(analysis.grandFixedMonthlyPremium)} · 갱신{' '}
              {formatKRW(analysis.grandRenewableMonthlyPremium)} ({renewableRatio}%)
            </p>
          </div>

          <div className="rounded-xl border border-border-subtle bg-canvas p-4">
            <span className="text-xs font-medium text-stone-500">
              선택 범위 확정 잔여 납입 총액
            </span>
            <p className="mt-1.5 text-xl font-extrabold text-stone-900">
              {formatManWon(analysis.grandRemainingPayment)}
            </p>
            <p className="mt-1 text-[11px] text-stone-500">
              구성원 {analysis.filteredMembers.length}명 · 유지 증권{' '}
              {analysis.grandActivePolicies}건
            </p>
          </div>

          <div className="rounded-xl border border-border-subtle bg-canvas p-4">
            <span className="text-xs font-medium text-stone-500">
              동일 세대 일배책 중복 점검
            </span>
            {analysis.duplicateLiabilityHouseholds.length > 0 ? (
              <>
                <p className="mt-1.5 flex items-center gap-1.5 text-lg font-extrabold text-gap-over">
                  <AlertTriangle className="h-5 w-5" />
                  중복 {analysis.duplicateLiabilityHouseholds.length}세대 감지
                </p>
                <p className="mt-1 text-[11px] text-stone-600">
                  {analysis.duplicateLiabilityHouseholds
                    .map((g) => g.householdName)
                    .join(', ')}
                  에서 중복 가입 확인됨
                </p>
              </>
            ) : (
              <>
                <p className="mt-1.5 flex items-center gap-1.5 text-lg font-extrabold text-gap-ok">
                  <CheckCircle2 className="h-5 w-5" />
                  세대 내 중복 없음
                </p>
                <p className="mt-1 text-[11px] text-stone-500">
                  세대별 가족일상생활배상책임 중복이 발견되지 않았습니다.
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 2. 세대별 독립 상세 카드 */}
      <div className="space-y-4">
        {analysis.groups.map((group) => (
          <div
            key={group.householdName}
            className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-xs"
          >
            {/* 세대 헤더 */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-canvas/70 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-brand-900 px-2.5 py-1 text-xs font-bold text-white">
                  {group.householdName}
                </span>
                <span className="flex items-center gap-1 text-xs font-medium text-stone-600">
                  <Users className="h-3.5 w-3.5" />
                  구성원 {group.members.length}명 · 유지 증권 {group.totalActivePolicies}건
                </span>
              </div>

              <div className="text-right">
                <span className="text-xs text-stone-500">세대 월 합계 </span>
                <strong className="text-base text-brand-900">
                  {formatKRW(group.totalMonthlyPremium)}
                </strong>
              </div>
            </div>

            {/* 동일 세대 일배책 중복 또는 미가입 안내 배너 */}
            <div className="px-5 pt-4">
              {group.hasLiabilityDuplicate ? (
                <div className="flex items-start gap-2 rounded-xl border border-orange-200 bg-orange-50 p-3 text-xs text-gap-over">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <strong className="block">
                      [{group.householdName}] 가족일상생활배상책임 중복 가입 (총{' '}
                      {group.totalLiabilityCount}건)
                    </strong>
                    <p className="mt-0.5 text-stone-700">
                      보유 현황:{' '}
                      {group.liabilityHolders
                        .map((h) => `${h.memberName}(${h.count}건)`)
                        .join(', ')}
                      . 같은 거주지 가족은 1건으로 세대원 전체가 보장되므로, 중복분 정리로 월 보험료를 아낄 수 있습니다.
                    </p>
                  </div>
                </div>
              ) : group.totalLiabilityCount === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-gold-100/50 p-3 text-xs text-stone-700">
                  <strong>[{group.householdName}] 일상생활배상책임 미보유:</strong> 세대원 중 최소 1명은
                  가족일상생활배상책임(1억 원) 가입을 권장합니다.
                </div>
              ) : (
                <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-gap-ok">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    [{group.householdName}] 일상생활배상책임 1건 적정 보유 (
                    {group.liabilityHolders[0]?.memberName})
                  </span>
                </div>
              )}
            </div>

            {/* 세대 구성원별 요약 테이블 */}
            <div className="overflow-x-auto p-5">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-border-subtle text-stone-500">
                    <th className="py-2 pr-3 font-medium">구성원</th>
                    <th className="px-3 py-2 text-center font-medium">유지 증권</th>
                    <th className="px-3 py-2 text-right font-medium">월 보험료</th>
                    <th className="px-3 py-2 text-right font-medium">남은 확정 납입액</th>
                    <th className="px-3 py-2 text-center font-medium">보장 점수</th>
                    <th className="py-2 pl-3 text-right font-medium">상세 보기</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {group.members.map((m) => (
                    <tr key={m.profile.id} className="hover:bg-canvas/60">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2">
                          <strong className="text-stone-900">{m.profile.name}</strong>
                          <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">
                            {RELATION_LABEL[m.profile.relationship]}
                          </span>
                          <span className="text-xs text-stone-400">
                            {m.age}세·{m.profile.gender === 'M' ? '남' : '여'}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center text-stone-700">
                        {m.activePolicyCount}건
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-stone-900">
                        {formatKRW(m.totalMonthlyPremium)}
                      </td>
                      <td className="px-3 py-3 text-right text-stone-700">
                        {formatManWon(m.totalRemainingPayment)}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`font-bold ${
                            m.overallScore >= 80
                              ? 'text-gap-ok'
                              : m.overallScore >= 55
                                ? 'text-gold-600'
                                : 'text-gap-short'
                          }`}
                        >
                          {m.overallScore}점
                        </span>
                        {m.highAlertCount > 0 && (
                          <span className="ml-1.5 rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-gap-short">
                            긴급 {m.highAlertCount}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        {m.profile.id !== undefined && (
                          <button
                            type="button"
                            onClick={() => onSelectProfile(m.profile.id!)}
                            className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
                          >
                            <span>개인 분석</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}