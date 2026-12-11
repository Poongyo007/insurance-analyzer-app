import { AlertTriangle, CalendarClock, ShieldCheck, Wallet } from 'lucide-react';
import {
  formatKRW,
  formatManWon,
  type InsuranceAnalysisReport
} from '../utils/analyzer';

interface OverviewCardsProps {
  report: InsuranceAnalysisReport;
}

export function OverviewCards({ report }: OverviewCardsProps) {
  const {
    totalMonthlyPremium,
    fixedMonthlyPremium,
    renewableMonthlyPremium,
    renewablePremiumRatio,
    totalRemainingPayment,
    hasLifelongPolicies,
    incomePremiumRatio,
    overallScore,
    activePolicyCount,
    paidUpPolicyCount,
    alerts
  } = report;

  const highAlertCount = alerts.filter((a) => a.severity === 'high').length;

  const scoreColor =
    overallScore >= 80
      ? 'text-gap-ok'
      : overallScore >= 55
        ? 'text-gold-600'
        : 'text-gap-short';

  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {/* 1. 월 총 보험료 (메인 딥 인디고 카드) */}
      <div className="rounded-2xl bg-brand-900 p-5 text-white shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-brand-100">월 총 납입 보험료</span>
          <Wallet className="h-4 w-4 text-gold-500" />
        </div>
        <div className="mt-2 text-2xl font-bold tracking-tight">
          {formatKRW(totalMonthlyPremium)}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-brand-100">
          <span>비갱신 {formatKRW(fixedMonthlyPremium)}</span>
          <span className="opacity-40">|</span>
          <span className="text-gold-100">
            갱신·전기납 {formatKRW(renewableMonthlyPremium)} ({renewablePremiumRatio}%)
          </span>
        </div>
        {incomePremiumRatio !== null && (
          <div className="mt-2 inline-flex items-center rounded-md bg-brand-950/60 px-2 py-0.5 text-xs">
            월 소득 대비{' '}
            <strong
              className={`ml-1 ${
                incomePremiumRatio > 10 ? 'text-rose-300' : 'text-emerald-300'
              }`}
            >
              {incomePremiumRatio}%
            </strong>
            <span className="ml-1 text-brand-100/70">(권장 5~10%)</span>
          </div>
        )}
      </div>

      {/* 2. 확정 잔여 총 납입액 */}
      <div className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-stone-500">남은 확정 납입 총액</span>
          <CalendarClock className="h-4 w-4 text-brand-700" />
        </div>
        <div className="mt-2 text-2xl font-bold text-stone-900">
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
            * 갱신·전기납 증권의 향후 납입액은 별도입니다.
          </p>
        )}
      </div>

      {/* 3. 종합 보장 점수 */}
      <div className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-stone-500">연령·성별 기준 보장 점수</span>
          <ShieldCheck className="h-4 w-4 text-brand-700" />
        </div>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className={`text-3xl font-extrabold ${scoreColor}`}>{overallScore}</span>
          <span className="text-sm font-medium text-stone-400">/ 100점</span>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-stone-100">
          <div
            className="h-full rounded-full bg-brand-700 transition-all duration-500"
            style={{ width: `${Math.min(100, overallScore)}%` }}
          />
        </div>
        <p className="mt-1.5 text-[11px] text-stone-500">
          핵심 담보 달성률 및 보장 범위 등급(넓음/협소) 합산
        </p>
      </div>

      {/* 4. 핵심 점검 포인트 (경고 요약) */}
      <div className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-stone-500">주요 점검·보완 알림</span>
          <AlertTriangle
            className={`h-4 w-4 ${highAlertCount > 0 ? 'text-gap-short' : 'text-gap-ok'}`}
          />
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span
            className={`text-2xl font-bold ${
              highAlertCount > 0 ? 'text-gap-short' : 'text-gap-ok'
            }`}
          >
            {highAlertCount > 0 ? `긴급 ${highAlertCount}건` : '양호'}
          </span>
          <span className="text-xs text-stone-400">전체 {alerts.length}건</span>
        </div>
        <p className="mt-2 line-clamp-2 text-xs text-stone-600">
          {alerts.length > 0
            ? alerts[0].title
            : '필수 담보 누락이나 비례보상 중복 가입이 발견되지 않았습니다.'}
        </p>
      </div>
    </section>
  );
}