import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { CalendarCheck2, TrendingUp } from 'lucide-react';
import {
  formatKRW,
  formatManWon,
  type InsuranceAnalysisReport,
  type PremiumTimelinePoint
} from '../utils/analyzer';

interface PaymentTimelineSectionProps {
  report: InsuranceAnalysisReport;
  renewalInflationPercent: number;
  onChangeInflation: (percent: number) => void;
}

interface TimelineTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: PremiumTimelinePoint }>;
}

function TimelineTooltip({ active, payload }: TimelineTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="max-w-xs rounded-xl border border-border-subtle bg-surface p-3 text-xs shadow-lg">
      <p className="font-bold text-stone-900">{point.label} 예상 월 보험료</p>
      <div className="mt-1.5 space-y-1">
        <p className="text-brand-700">
          비갱신(확정): <strong>{formatKRW(point.fixedMonthlyPremium)}</strong>
        </p>
        <p className="text-gold-600">
          갱신·전기납(기본): <strong>{formatKRW(point.baseRenewableMonthlyPremium)}</strong>
        </p>
        {point.inflationDeltaMonthly > 0 && (
          <p className="text-gap-short">
            갱신 인상 예상분: <strong>+{formatKRW(point.inflationDeltaMonthly)}</strong>
          </p>
        )}
        <p className="border-t border-stone-100 pt-1 font-bold text-stone-900">
          예상 합계: {formatKRW(point.totalMonthlyPremium)} / 월
        </p>
      </div>
      {point.finishingPolicies.length > 0 && (
        <div className="mt-2 rounded-lg bg-emerald-50 p-2 text-[11px] text-gap-ok">
          <p className="font-bold">이 해에 납입 완료:</p>
          <ul className="mt-0.5 list-disc pl-3.5">
            {point.finishingPolicies.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const INFLATION_PRESETS = [
  { label: '인상 없음 (0%)', value: 0 },
  { label: '완만 (+15%)', value: 15 },
  { label: '일반 (+25%)', value: 25 },
  { label: '고위험 (+40%)', value: 40 }
];

export function PaymentTimelineSection({
  report,
  renewalInflationPercent,
  onChangeInflation
}: PaymentTimelineSectionProps) {
  const { paymentTimeline, policySchedules, renewableMonthlyPremium } = report;

  const milestones = paymentTimeline.filter((p) => p.finishingPolicies.length > 0);
  const currentYear = new Date().getFullYear();
  const point10Y = paymentTimeline.find((p) => p.year === currentYear + 10);
  const point20Y = paymentTimeline.find((p) => p.year === currentYear + 20);

  return (
    <section className="space-y-5">
      {/* 1. 갱신형 보험료 인상 시뮬레이터 컨트롤 */}
      <div className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-gold-600" />
              <h2 className="text-base font-bold text-stone-900">
                갱신형 보험료 인상 시뮬레이터
              </h2>
            </div>
            <p className="mt-1 text-xs text-stone-500">
              갱신 주기(미기재 시 5년 가정)마다 갱신형 특약 보험료가 복리로 인상될 때의 미래 월 지출을 예측합니다.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {INFLATION_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => onChangeInflation(preset.value)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  renewalInflationPercent === preset.value
                    ? 'bg-brand-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-4 rounded-xl bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs font-semibold text-stone-700">
              <span>갱신 주기당 예상 인상률</span>
              <span className="text-sm font-extrabold text-brand-900">
                +{renewalInflationPercent}% / 주기
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={50}
              step={5}
              value={renewalInflationPercent}
              onChange={(e) => onChangeInflation(Number(e.target.value))}
              className="mt-2 w-full accent-brand-700"
            />
            <div className="flex justify-between text-[10px] text-stone-400">
              <span>0%</span>
              <span>25%</span>
              <span>50%</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:w-80">
            <div className="rounded-lg border border-border-subtle bg-surface p-2.5 text-xs">
              <span className="block text-[10px] text-stone-400">
                10년 뒤 ({currentYear + 10}년) 월 예상
              </span>
              <strong className="mt-0.5 block text-sm text-stone-900">
                {point10Y ? formatKRW(point10Y.totalMonthlyPremium) : '-'}
              </strong>
              {point10Y && point10Y.inflationDeltaMonthly > 0 && (
                <span className="text-[10px] font-semibold text-gap-short">
                  인상분 +{formatKRW(point10Y.inflationDeltaMonthly)}
                </span>
              )}
            </div>
            <div className="rounded-lg border border-border-subtle bg-surface p-2.5 text-xs">
              <span className="block text-[10px] text-stone-400">
                20년 뒤 ({currentYear + 20}년) 월 예상
              </span>
              <strong className="mt-0.5 block text-sm text-stone-900">
                {point20Y ? formatKRW(point20Y.totalMonthlyPremium) : '-'}
              </strong>
              {point20Y && point20Y.inflationDeltaMonthly > 0 && (
                <span className="text-[10px] font-semibold text-gap-short">
                  인상분 +{formatKRW(point20Y.inflationDeltaMonthly)}
                </span>
              )}
            </div>
          </div>
        </div>

        {renewableMonthlyPremium === 0 && (
          <p className="mt-2 text-xs text-gap-ok">
            * 현재 갱신형·전기납 증권이 없어 인상률을 높여도 월 보험료가 상승하지 않습니다.
          </p>
        )}
      </div>

      {/* 2. 연도별 월 보험료 변화 타임라인 차트 */}
      <div className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs">
        <div className="mb-4">
          <h2 className="text-base font-bold text-stone-900">
            연도별 월 보험료 납입 만기 & 인상 추이 타임라인
          </h2>
          <p className="text-xs text-stone-500">
            비갱신 완납에 따른 지출 감소와 갱신형 인상 리스크를 한 그래프에서 비교합니다.
          </p>
        </div>

        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={paymentTimeline}
              margin={{ top: 8, right: 16, left: 8, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7e5e4" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#78716c' }} />
              <YAxis
                tick={{ fontSize: 11, fill: '#78716c' }}
                tickFormatter={(v: number) => `${Math.round(v / 10_000)}만`}
              />
              <Tooltip content={<TimelineTooltip />} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar
                dataKey="fixedMonthlyPremium"
                name="비갱신(확정 납입)"
                stackId="premium"
                fill="#4338ca"
              />
              <Bar
                dataKey="baseRenewableMonthlyPremium"
                name="갱신형·전기납(기본)"
                stackId="premium"
                fill="#f59e0b"
              />
              <Bar
                dataKey="inflationDeltaMonthly"
                name="갱신 인상 예상분"
                stackId="premium"
                fill="#e11d48"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* 완납 마일스톤 배지 */}
        {milestones.length > 0 && (
          <div className="mt-4 rounded-xl bg-canvas p-3.5">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-brand-900">
              <CalendarCheck2 className="h-4 w-4 text-gap-ok" />
              <span>예정된 완납 마일스톤</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {milestones.map((m) => (
                <div
                  key={m.year}
                  className="rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs"
                >
                  <strong className="text-brand-700">{m.year}년</strong>
                  <span className="ml-1.5 text-stone-700">
                    {m.finishingPolicies.join(', ')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. 증권별 상세 납입 만기 테이블 */}
      <div className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs">
        <h3 className="mb-3 text-base font-bold text-stone-900">
          증권별 월 보험료 및 납입 종료 일정
        </h3>
        {policySchedules.length === 0 ? (
          <p className="py-6 text-center text-sm text-stone-400">
            유지 중인 보험 증권이 없습니다.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-stone-500">
                  <th className="py-2.5 pr-3 font-medium">보험사 / 상품명</th>
                  <th className="px-3 py-2.5 font-medium">유형</th>
                  <th className="px-3 py-2.5 text-right font-medium">월 보험료</th>
                  <th className="px-3 py-2.5 font-medium">납입 종료 (남은 기간)</th>
                  <th className="px-3 py-2.5 font-medium">보장 만기</th>
                  <th className="py-2.5 pl-3 text-right font-medium">남은 납입 총액</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {policySchedules.map((sched) => {
                  const { policy } = sched;
                  const renewalLabel =
                    policy.renewalType === 'non_renewable'
                      ? '비갱신'
                      : policy.renewalType === 'renewable'
                        ? `갱신(${policy.renewalCycleYears ?? 5}년)`
                        : '혼합형';

                  return (
                    <tr key={policy.id} className="hover:bg-canvas/60">
                      <td className="py-3 pr-3">
                        <span className="block text-[11px] font-semibold text-brand-700">
                          {policy.insurer}
                        </span>
                        <span className="font-medium text-stone-900">
                          {policy.productName}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            policy.renewalType === 'non_renewable'
                              ? 'bg-brand-50 text-brand-700'
                              : 'bg-gold-100 text-gold-600'
                          }`}
                        >
                          {renewalLabel}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-stone-900">
                        {formatKRW(policy.monthlyPremium)}
                      </td>
                      <td className="px-3 py-3 text-stone-700">{sched.displayEndDate}</td>
                      <td className="px-3 py-3 text-stone-600">
                        {policy.maturityDescription}
                      </td>
                      <td className="py-3 pl-3 text-right font-semibold text-stone-800">
                        {sched.remainingTotalAmount !== null
                          ? formatManWon(sched.remainingTotalAmount)
                          : '변동(전기납)'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}