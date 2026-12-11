import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  PlusCircle,
  ShieldCheck,
  Wallet
} from 'lucide-react';
import type { AiRecommendedAddition } from '../services/aiReportGenerator';
import {
  formatKRW,
  formatManWon,
  type InsuranceAnalysisReport
} from '../utils/analyzer';

interface OverviewCardsProps {
  report: InsuranceAnalysisReport;
  aiRecommendations: AiRecommendedAddition[] | null;
  onClickAlerts: () => void;
  onClickRecommendations: () => void;
}

export function OverviewCards({
  report,
  aiRecommendations,
  onClickAlerts,
  onClickRecommendations
}: OverviewCardsProps) {
  const {
    totalMonthlyPremium,
    fixedMonthlyPremium,
    renewablePremiumRatio,
    totalRemainingPayment,
    hasLifelongPolicies,
    incomePremiumRatio,
    overallScore,
    activePolicyCount,
    paidUpPolicyCount,
    alerts,
    missingRecommendations
  } = report;

  const highAlertCount = alerts.filter((a) => a.severity === 'high').length;

  const scoreColor =
    overallScore >= 80
      ? 'text-gap-ok'
      : overallScore >= 55
        ? 'text-gold-600'
        : 'text-gap-short';

  // 5번 카드 표시용: AI 종합 리포트 결과가 있으면 우선 사용, 없으면 기본 분석 누락 담보 사용
  const isAiBased = aiRecommendations !== null;
  const recommendationNames = isAiBased
    ? aiRecommendations.map((r) => r.name)
    : missingRecommendations.map((m) => m.benchmark.label);
  const recCount = recommendationNames.length;
  const recPreviewText =
    recCount === 0
      ? '필수 담보가 대부분 충족되었습니다.'
      : recCount <= 2
        ? recommendationNames.join(', ')
        : `${recommendationNames.slice(0, 2).join(', ')} 외 ${recCount - 2}건`;

  return (
    <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {/* 1. 월 총 보험료 */}
      <div className="rounded-2xl bg-brand-900 p-4 text-white shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-brand-100">월 총 납입 보험료</span>
          <Wallet className="h-4 w-4 text-gold-500" />
        </div>
        <div className="mt-2 text-xl font-bold tracking-tight sm:text-2xl">
          {formatKRW(totalMonthlyPremium)}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-brand-100">
          <span>비갱신 {formatKRW(fixedMonthlyPremium)}</span>
          <span className="opacity-40">|</span>
          <span className="text-gold-100">갱신 {renewablePremiumRatio}%</span>
        </div>
        {incomePremiumRatio !== null && (
          <div className="mt-2 inline-flex items-center rounded-md bg-brand-950/60 px-2 py-0.5 text-[11px]">
            월 소득 대비{' '}
            <strong
              className={`ml-1 ${
                incomePremiumRatio > 10 ? 'text-rose-300' : 'text-emerald-300'
              }`}
            >
              {incomePremiumRatio}%
            </strong>
          </div>
        )}
      </div>

      {/* 2. 확정 잔여 총 납입액 */}
      <div className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-stone-500">남은 확정 납입 총액</span>
          <CalendarClock className="h-4 w-4 text-brand-700" />
        </div>
        <div className="mt-2 text-xl font-bold text-stone-900 sm:text-2xl">
          {formatManWon(totalRemainingPayment)}
        </div>
        <p className="mt-2 text-xs text-stone-500">
          유지 중 <strong className="text-stone-800">{activePolicyCount}건</strong>
          {paidUpPolicyCount > 0 && (
            <>
              {' '}
              · 완납 <strong className="text-gap-ok">{paidUpPolicyCount}건</strong>
            </>
          )}
        </p>
        {hasLifelongPolicies && (
          <p className="mt-1 text-[11px] font-medium text-gold-600">
            * 갱신·전기납 향후 납입액 별도
          </p>
        )}
      </div>

      {/* 3. 종합 보장 점수 */}
      <div className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-stone-500">연령·성별 보장 점수</span>
          <ShieldCheck className="h-4 w-4 text-brand-700" />
        </div>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className={`text-2xl font-extrabold sm:text-3xl ${scoreColor}`}>
            {overallScore}
          </span>
          <span className="text-xs font-medium text-stone-400">/ 100점</span>
        </div>
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-stone-100">
          <div
            className="h-full rounded-full bg-brand-700 transition-all duration-500"
            style={{ width: `${Math.min(100, overallScore)}%` }}
          />
        </div>
        <p className="mt-1.5 text-[11px] text-stone-500">
          핵심 담보 달성률 · 범위 등급 반영
        </p>
      </div>

      {/* 4. 주요 점검·보완 알림 (클릭 시 보유 증권·진단 탭의 알림 위치로 이동) */}
      <button
        type="button"
        onClick={onClickAlerts}
        className="group flex flex-col justify-between rounded-2xl border border-border-subtle bg-surface p-4 text-left shadow-xs transition hover:border-gap-short/60 hover:bg-rose-50/30 hover:shadow-sm"
      >
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">주요 점검·보완 알림</span>
            <AlertTriangle
              className={`h-4 w-4 ${highAlertCount > 0 ? 'text-gap-short' : 'text-gap-ok'}`}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-xl font-bold sm:text-2xl ${
                highAlertCount > 0 ? 'text-gap-short' : 'text-gap-ok'
              }`}
            >
              {highAlertCount > 0 ? `긴급 ${highAlertCount}건` : '양호'}
            </span>
            <span className="text-xs text-stone-400">전체 {alerts.length}건</span>
          </div>
          <p className="mt-1.5 line-clamp-1 text-xs text-stone-600">
            {alerts.length > 0 ? alerts[0].title : '긴급 누락·중복 없음'}
          </p>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] font-semibold text-brand-700 group-hover:text-gap-short">
          <span>클릭해 알림 상세 보기</span>
          <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </div>
      </button>

      {/* 5. 증권에 없는 맞춤 추천 담보 (클릭 시 AI 종합 리포트 추천 담보 위치로 이동) */}
      <button
        type="button"
        onClick={onClickRecommendations}
        className="group flex flex-col justify-between rounded-2xl border border-brand-100 bg-brand-50/40 p-4 text-left shadow-xs transition hover:border-brand-700 hover:bg-brand-50/80 hover:shadow-sm"
      >
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-brand-900">맞춤 추천 담보</span>
            <PlusCircle className="h-4 w-4 text-brand-700" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-brand-900 sm:text-2xl">
              {recCount > 0 ? `${recCount}건` : '충족'}
            </span>
            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
              {isAiBased ? 'AI 추천' : '기본 추천'}
            </span>
          </div>
          <p className="mt-1.5 line-clamp-1 text-xs text-stone-700" title={recommendationNames.join(', ')}>
            {recPreviewText}
          </p>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] font-semibold text-brand-700">
          <span>{isAiBased ? '추천 담보 바로 이동' : 'AI 리포트에서 확인'}</span>
          <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </div>
      </button>
    </section>
  );
}