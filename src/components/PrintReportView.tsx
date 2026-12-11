import { getCachedAiReport } from '../services/aiReportGenerator';
import type { Policy } from '../types/insurance';
import {
  formatKRW,
  formatManWon,
  getHouseholdLabel,
  type GapStatus,
  type InsuranceAnalysisReport
} from '../utils/analyzer';

interface PrintReportViewProps {
  report: InsuranceAnalysisReport;
  policies: Policy[];
}

const PRINT_STATUS_TEXT: Record<GapStatus, string> = {
  missing: '미가입',
  short: '부족',
  adequate: '적정',
  over: '초과',
  duplicate: '중복 경고',
  optional_none: '선택'
};

export function PrintReportView({ report, policies }: PrintReportViewProps) {
  const cachedAi = report.profile.id ? getCachedAiReport(report.profile.id) : null;
  const printDate = new Date().toLocaleDateString('ko-KR');

  return (
    <div className="print-only mx-auto max-w-[190mm] space-y-5 text-stone-900">
      {/* 1. 문서 상단 헤더 */}
      <header className="flex items-end justify-between border-b-2 border-brand-900 pb-3">
        <div>
          <p className="text-[11px] font-bold tracking-wider text-brand-700">
            AI INSURANCE PORTFOLIO REPORT
          </p>
          <h1 className="text-2xl font-black text-brand-900">
            {report.profile.name}님 보험 보장분석 요약서
          </h1>
          <p className="mt-1 text-xs text-stone-600">
            {report.profileAge}세 ({report.profile.birthYear}년생 ·{' '}
            {report.profile.gender === 'M' ? '남성' : '여성'}) · 세대:{' '}
            {getHouseholdLabel(report.profile)} ·{' '}
            {report.profile.isDriver ? '운전자' : '비운전자'} ·{' '}
            {report.profile.hasDependents ? '부양가족 있음' : '부양가족 없음'}
          </p>
          {report.profile.healthLink && report.profile.healthLink.findings.length > 0 && (
            <p className="mt-1 text-[11px] font-semibold text-brand-700">
              건강검진 연동 반영:{' '}
              {report.profile.healthLink.findings.map((f) => f.label).join(', ')}
            </p>
          )}
        </div>
        <div className="text-right text-xs text-stone-500">
          <p>출력일: {printDate}</p>
          <p>유지 증권: {report.activePolicyCount}건</p>
        </div>
      </header>

      {/* 2. 핵심 KPI 요약 바 */}
      <section className="print-avoid-break grid grid-cols-4 gap-2.5 text-xs">
        <div className="rounded-lg border border-stone-300 p-3">
          <span className="block text-[10px] text-stone-500">월 총 보험료</span>
          <strong className="mt-1 block text-base text-brand-900">
            {formatKRW(report.totalMonthlyPremium)}
          </strong>
          <span className="text-[10px] text-stone-500">
            갱신 비중 {report.renewablePremiumRatio}%
          </span>
        </div>
        <div className="rounded-lg border border-stone-300 p-3">
          <span className="block text-[10px] text-stone-500">남은 확정 납입총액</span>
          <strong className="mt-1 block text-base text-stone-900">
            {formatManWon(report.totalRemainingPayment)}
          </strong>
          <span className="text-[10px] text-stone-500">
            {report.hasLifelongPolicies ? '전기납 별도' : '확정 기준'}
          </span>
        </div>
        <div className="rounded-lg border border-stone-300 p-3">
          <span className="block text-[10px] text-stone-500">종합 보장 점수</span>
          <strong className="mt-1 block text-base text-brand-900">
            {report.overallScore} / 100점
          </strong>
          <span className="text-[10px] text-stone-500">
            {report.incomePremiumRatio !== null
              ? `소득 대비 ${report.incomePremiumRatio}%`
              : '연령·성별 기준'}
          </span>
        </div>
        <div className="rounded-lg border border-stone-300 p-3">
          <span className="block text-[10px] text-stone-500">긴급 점검 알림</span>
          <strong className="mt-1 block text-base text-gap-short">
            {report.alerts.filter((a) => a.severity === 'high').length}건
          </strong>
          <span className="text-[10px] text-stone-500">
            전체 알림 {report.alerts.length}건
          </span>
        </div>
      </section>

      {/* 3. 항목별 보장금액 vs 권장 기준 비교표 */}
      <section className="print-avoid-break">
        <h2 className="mb-2 border-l-4 border-brand-900 pl-2 text-sm font-bold">
          1. 표준 담보별 보유 현황 및 과부족 비교
        </h2>
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="border-y border-stone-400 bg-stone-100">
              <th className="py-1.5 pl-2 text-left">표준 담보 항목</th>
              <th className="py-1.5 text-right">내 보유금액</th>
              <th className="py-1.5 text-right">권장 기준액</th>
              <th className="py-1.5 text-right">과부족 차이</th>
              <th className="py-1.5 pr-2 text-center">판정</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200">
            {report.categoryAnalyses
              .filter((c) => c.benchmark.category !== 'other')
              .map((c) => (
                <tr key={c.benchmark.category}>
                  <td className="py-1.5 pl-2 font-medium">
                    {c.benchmark.label}
                    {c.hasScopeWarning && (
                      <span className="ml-1 text-[10px] text-gap-short">(범위협소)</span>
                    )}
                  </td>
                  <td className="py-1.5 text-right font-semibold">
                    {c.benchmark.isProportional
                      ? c.enrolledPolicyCount > 0
                        ? `${c.enrolledPolicyCount}건 가입`
                        : '미가입'
                      : formatManWon(c.currentAmount)}
                  </td>
                  <td className="py-1.5 text-right text-stone-600">
                    {c.benchmark.isProportional
                      ? '1건 필수'
                      : c.targetAmount > 0
                        ? formatManWon(c.targetAmount)
                        : '선택'}
                  </td>
                  <td className="py-1.5 text-right font-semibold">
                    {c.benchmark.isProportional || c.targetAmount === 0
                      ? '-'
                      : `${c.gapAmount > 0 ? '+' : ''}${formatManWon(c.gapAmount)}`}
                  </td>
                  <td className="py-1.5 pr-2 text-center font-bold">
                    {PRINT_STATUS_TEXT[c.status]}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </section>

      {/* 4. 보유 증권 및 납입 만기 현황 */}
      <section className="print-avoid-break">
        <h2 className="mb-2 border-l-4 border-brand-900 pl-2 text-sm font-bold">
          2. 보유 증권 및 월 보험료·납입 종료 일정 ({policies.length}건)
        </h2>
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="border-y border-stone-400 bg-stone-100">
              <th className="py-1.5 pl-2 text-left">보험사 / 상품명</th>
              <th className="py-1.5 text-center">계약일</th>
              <th className="py-1.5 text-right">월 보험료</th>
              <th className="py-1.5 text-center">납입 종료</th>
              <th className="py-1.5 pr-2 text-center">보장 만기</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200">
            {policies.map((p) => (
              <tr key={p.id}>
                <td className="py-1.5 pl-2">
                  <strong>[{p.insurer}]</strong> {p.productName}
                </td>
                <td className="py-1.5 text-center">{p.contractDate}</td>
                <td className="py-1.5 text-right font-semibold">
                  {formatKRW(p.monthlyPremium)}
                </td>
                <td className="py-1.5 text-center">{p.paymentEndDate}</td>
                <td className="py-1.5 pr-2 text-center">{p.maturityDescription}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* 5. 핵심 진단 알림 및 AI 종합 리포트 요약 */}
      {report.alerts.length > 0 && (
        <section className="print-avoid-break">
          <h2 className="mb-2 border-l-4 border-brand-900 pl-2 text-sm font-bold">
            3. 핵심 점검 및 보완 포인트
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-[11px] leading-relaxed">
            {report.alerts.slice(0, 8).map((a) => (
              <li key={a.id}>
                <strong>{a.title}:</strong> {a.description}
              </li>
            ))}
          </ul>
        </section>
      )}

      {cachedAi && (
        <section className="print-avoid-break rounded-lg border border-stone-300 p-3.5 text-[11px]">
          <h2 className="font-bold text-brand-900">
            4. AI 종합 리포트 요약 (등급: {cachedAi.grade} — {cachedAi.headline})
          </h2>
          <ul className="mt-1.5 list-decimal space-y-1 pl-4">
            {cachedAi.executiveSummary.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
          <p className="mt-2 border-t border-stone-200 pt-2 text-stone-700">
            <strong>납입 전략:</strong> {cachedAi.premiumAdvice}
          </p>
        </section>
      )}
    </div>
  );
}