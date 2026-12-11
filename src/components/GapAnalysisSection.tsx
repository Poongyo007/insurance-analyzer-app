import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Activity, Check, ChevronDown, ChevronUp, Pencil, X } from 'lucide-react';
import type { CanonicalCategory, ScopeTier } from '../types/insurance';
import {
  formatManWon,
  type CategoryGapAnalysis,
  type GapStatus,
  type InsuranceAnalysisReport
} from '../utils/analyzer';

interface GapAnalysisSectionProps {
  report: InsuranceAnalysisReport;
  onUpdateTarget: (category: CanonicalCategory, newAmount: number) => Promise<void>;
}

interface GapChartRow {
  label: string;
  currentMan: number;
  targetMan: number;
  baseTargetMan: number;
  healthBoostMan: number;
  healthLinkedNote?: string;
  status: GapStatus;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: GapChartRow }>;
}

function GapChartTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;
  const diff = row.currentMan - row.targetMan;

  return (
    <div className="max-w-xs rounded-xl border border-border-subtle bg-surface p-3 text-xs shadow-lg">
      <p className="font-bold text-stone-900">{row.label}</p>
      <div className="mt-1.5 space-y-1">
        <p className="text-brand-700">
          내 보장금액: <strong>{row.currentMan.toLocaleString('ko-KR')}만 원</strong>
        </p>
        {row.healthBoostMan > 0 ? (
          <>
            <p className="text-stone-400 line-through">
              기본 권장액: {row.baseTargetMan.toLocaleString('ko-KR')}만 원
            </p>
            <p className="font-semibold text-gold-600">
              검진 상향 기준: <strong>{row.targetMan.toLocaleString('ko-KR')}만 원</strong>{' '}
              (+{row.healthBoostMan.toLocaleString('ko-KR')}만 원)
            </p>
            {row.healthLinkedNote && (
              <p className="rounded bg-gold-100/70 px-2 py-1 text-[10px] leading-snug text-stone-700">
                {row.healthLinkedNote}
              </p>
            )}
          </>
        ) : (
          <p className="text-stone-500">
            권장 기준액: <strong>{row.targetMan.toLocaleString('ko-KR')}만 원</strong>
          </p>
        )}
        <p
          className={`pt-0.5 font-semibold ${
            diff < 0 ? 'text-gap-short' : diff > 0 ? 'text-gap-ok' : 'text-stone-700'
          }`}
        >
          차이: {diff > 0 ? '+' : ''}
          {diff.toLocaleString('ko-KR')}만 원
        </p>
      </div>
    </div>
  );
}

const STATUS_BADGE: Record<GapStatus, { text: string; className: string }> = {
  missing: { text: '미가입', className: 'bg-rose-100 text-gap-short' },
  short: { text: '부족', className: 'bg-rose-50 text-gap-short border border-rose-200' },
  adequate: { text: '적정', className: 'bg-emerald-50 text-gap-ok border border-emerald-200' },
  over: { text: '초과', className: 'bg-orange-50 text-gap-over border border-orange-200' },
  duplicate: { text: '중복 경고', className: 'bg-orange-100 text-gap-over font-bold' },
  optional_none: { text: '선택 미가입', className: 'bg-stone-100 text-stone-500' }
};

const SCOPE_BADGE: Record<ScopeTier, { text: string; className: string }> = {
  broad: { text: '범위 상(넓음)', className: 'bg-brand-50 text-brand-700' },
  medium: { text: '범위 중', className: 'bg-gold-100 text-gold-600' },
  narrow: { text: '범위 하(협소)', className: 'bg-rose-100 text-gap-short' },
  na: { text: '', className: '' }
};

export function GapAnalysisSection({ report, onUpdateTarget }: GapAnalysisSectionProps) {
  const [selectedGroup, setSelectedGroup] = useState<string>('전체');
  const [expandedCat, setExpandedCat] = useState<CanonicalCategory | null>(null);
  const [editingCat, setEditingCat] = useState<CanonicalCategory | null>(null);
  const [editManWonValue, setEditManWonValue] = useState<string>('');

  const groups = ['전체', '실손', '3대 진단비', '수술·치료', '장해·사망', '배상·운전', '노후·기타'];

  const chartData: GapChartRow[] = report.categoryAnalyses
    .filter(
      (c) =>
        c.benchmark.category !== 'other' &&
        !c.benchmark.isProportional &&
        (c.targetAmount > 0 || c.currentAmount > 0)
    )
    .map((c) => {
      const targetMan = Math.round(c.targetAmount / 10_000);
      const boostMan = Math.round((c.benchmark.healthBoostAmount ?? 0) / 10_000);
      const baseMan =
        c.benchmark.baseTargetAmount !== undefined
          ? Math.round(c.benchmark.baseTargetAmount / 10_000)
          : targetMan;

      return {
        label:
          (boostMan > 0 ? '★ ' : '') +
          c.benchmark.label.replace(' 진단비', '').replace(' (3% 이상)', ''),
        currentMan: Math.round(c.currentAmount / 10_000),
        targetMan,
        baseTargetMan: baseMan,
        healthBoostMan: boostMan,
        healthLinkedNote: c.benchmark.healthLinkedNote,
        status: c.status
      };
    });

  const hasAnyHealthBoost = chartData.some((d) => d.healthBoostMan > 0);

  const filteredList = report.categoryAnalyses.filter((c) =>
    selectedGroup === '전체' ? true : c.benchmark.group === selectedGroup
  );

  const startEditTarget = (item: CategoryGapAnalysis) => {
    setEditingCat(item.benchmark.category);
    setEditManWonValue(String(Math.round(item.targetAmount / 10_000)));
  };

  const saveEditTarget = async (category: CanonicalCategory) => {
    const parsedMan = Number(editManWonValue.replace(/,/g, ''));
    if (!Number.isNaN(parsedMan) && parsedMan >= 0) {
      await onUpdateTarget(category, Math.round(parsedMan) * 10_000);
    }
    setEditingCat(null);
  };

  return (
    <section className="space-y-5">
      {/* 1. 권장 대비 과부족(Gap) 수평 비교 바 차트 */}
      <div className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-stone-900">
              권장 보장금액 vs 내 보유금액 비교 (단위: 만 원)
            </h2>
            <p className="text-xs text-stone-500">
              {report.profile.name}님({report.profileAge}세·
              {report.profile.gender === 'M' ? '남' : '여'}) 맞춤 권장 기준 대비 과부족 현황
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-brand-700" />내 보장금액
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-stone-300" />기본 권장 기준
            </span>
            {hasAnyHealthBoost && (
              <span className="flex items-center gap-1.5 font-semibold text-gold-600">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-gold-500" />
                ★ 검진 연동 상향 기준
              </span>
            )}
          </div>
        </div>

        <div className="h-[340px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 4, right: 24, left: 20, bottom: 4 }}
              barGap={3}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e7e5e4" />
              <XAxis
                type="number"
                tick={{ fontSize: 11, fill: '#78716c' }}
                tickFormatter={(v: number) => `${v.toLocaleString('ko-KR')}`}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={118}
                tick={{ fontSize: 11, fill: '#292524', fontWeight: 500 }}
              />
              <Tooltip content={<GapChartTooltip />} />
              <Bar dataKey="targetMan" name="권장 기준" radius={[0, 4, 4, 0]} barSize={10}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.label}
                    fill={entry.healthBoostMan > 0 ? '#f59e0b' : '#d6d3d1'}
                  />
                ))}
              </Bar>
              <Bar
                dataKey="currentMan"
                name="내 보장금액"
                fill="#4338ca"
                radius={[0, 4, 4, 0]}
                barSize={10}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. 항목별 과부족 상세 매트릭스 및 특약 펼치기 */}
      <div className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-stone-900">
            항목별 상세 보장 내역 & 과부족 진단
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {groups.map((grp) => (
              <button
                key={grp}
                type="button"
                onClick={() => setSelectedGroup(grp)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  selectedGroup === grp
                    ? 'bg-brand-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {grp}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-border-subtle">
          {filteredList.map((item) => {
            const { benchmark, status, currentAmount, targetAmount, gapAmount, items } = item;
            const isExpanded = expandedCat === benchmark.category;
            const isEditing = editingCat === benchmark.category;
            const badge = STATUS_BADGE[status];
            const scopeBadge = SCOPE_BADGE[item.bestScopeTier];
            const isHealthBoosted = Boolean(
              benchmark.healthBoostAmount && benchmark.healthBoostAmount > 0
            );

            return (
              <div
                key={benchmark.category}
                className={`px-2.5 py-3.5 transition ${
                  isHealthBoosted
                    ? 'rounded-xl border-l-4 border-l-gold-500 bg-gold-100/35'
                    : ''
                }`}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  {/* 좌측: 항목명, 상태 배지, 범위 등급, 건강검진 상향 배지 */}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCat(isExpanded ? null : benchmark.category)
                        }
                        className="flex items-center gap-1.5 text-left font-semibold text-stone-900 hover:text-brand-700"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4 text-stone-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-stone-400" />
                        )}
                        <span>{benchmark.label}</span>
                      </button>

                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                      >
                        {badge.text}
                      </span>

                      {isHealthBoosted && benchmark.healthBoostAmount && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-gold-100 px-2 py-0.5 text-[11px] font-bold text-gold-600">
                          <Activity className="h-3 w-3" />
                          검진 상향 +{formatManWon(benchmark.healthBoostAmount)}
                        </span>
                      )}

                      {benchmark.hasScopeTier && item.bestScopeTier !== 'na' && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${scopeBadge.className}`}
                        >
                          {scopeBadge.text}
                        </span>
                      )}

                      <span className="text-xs text-stone-400">
                        ({items.length}개 특약)
                      </span>
                    </div>

                    {isHealthBoosted && benchmark.healthLinkedNote && (
                      <p className="mt-1 pl-5.5 text-[11px] font-medium text-gold-600">
                        {benchmark.healthLinkedNote}
                      </p>
                    )}
                  </div>

                  {/* 우측: 내 보장 / 권장 목표(취소선 비교 + 수정 가능) / 과부족 금액 */}
                  <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
                    <div className="text-right">
                      <span className="block text-[10px] text-stone-400">내 보장</span>
                      <strong className="text-stone-900">
                        {benchmark.isProportional
                          ? item.enrolledPolicyCount > 0
                            ? `${item.enrolledPolicyCount}건 가입`
                            : '미가입'
                          : formatManWon(currentAmount)}
                      </strong>
                    </div>

                    <div className="text-right">
                      <span className="block text-[10px] text-stone-400">
                        {isHealthBoosted ? '검진 상향 기준' : '권장 기준'}
                      </span>
                      {isEditing ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            step={100}
                            value={editManWonValue}
                            onChange={(e) => setEditManWonValue(e.target.value)}
                            className="w-20 rounded border border-brand-600 px-1.5 py-0.5 text-right text-xs"
                          />
                          <span className="text-[11px] text-stone-500">만</span>
                          <button
                            type="button"
                            onClick={() => void saveEditTarget(benchmark.category)}
                            className="rounded bg-brand-700 p-1 text-white"
                            title="저장"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCat(null)}
                            className="rounded bg-stone-200 p-1 text-stone-700"
                            title="취소"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-end gap-1.5 text-stone-600">
                          {isHealthBoosted && benchmark.baseTargetAmount !== undefined ? (
                            <>
                              <span className="text-[11px] text-stone-400 line-through">
                                {formatManWon(benchmark.baseTargetAmount)}
                              </span>
                              <span className="font-extrabold text-gold-600">
                                {formatManWon(targetAmount)}
                              </span>
                            </>
                          ) : (
                            <span>
                              {benchmark.isProportional
                                ? '1건 필수'
                                : targetAmount > 0
                                  ? formatManWon(targetAmount)
                                  : '선택'}
                            </span>
                          )}
                          {!benchmark.isProportional && (
                            <button
                              type="button"
                              onClick={() => startEditTarget(item)}
                              className="text-stone-400 hover:text-brand-700"
                              title="권장 금액 직접 수정"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {!benchmark.isProportional && targetAmount > 0 && (
                      <div className="min-w-[88px] text-right">
                        <span className="block text-[10px] text-stone-400">과부족</span>
                        <strong
                          className={
                            gapAmount < 0
                              ? 'text-gap-short'
                              : status === 'over'
                                ? 'text-gap-over'
                                : 'text-gap-ok'
                          }
                        >
                          {gapAmount > 0 ? '+' : ''}
                          {formatManWon(gapAmount)}
                        </strong>
                      </div>
                    )}
                  </div>
                </div>

                {/* 펼침 영역: 증권별 세부 특약 + AI 평문 해설 */}
                {isExpanded && (
                  <div className="mt-3 rounded-xl bg-canvas p-3.5 text-xs">
                    <p className="mb-2 text-stone-600">
                      <strong className="text-brand-900">점검 기준:</strong>{' '}
                      {benchmark.broadScopeDesc}
                    </p>
                    {item.hasScopeWarning && item.scopeWarningMessage && (
                      <div className="mb-2.5 rounded-lg bg-rose-50 px-3 py-2 text-gap-short">
                        {item.scopeWarningMessage}
                      </div>
                    )}
                    {items.length === 0 ? (
                      <p className="text-stone-500">
                        현재 등록된 증권에 해당 담보가 없습니다. ({benchmark.recommendationReason})
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {items.map((cov) => (
                          <div
                            key={cov.id}
                            className="rounded-lg border border-border-subtle bg-surface p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="mr-1.5 rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
                                  {cov.insurer}
                                </span>
                                <span className="font-semibold text-stone-900">
                                  {cov.originalName}
                                </span>
                                {cov.isRenewable && (
                                  <span className="ml-1.5 rounded bg-gold-100 px-1.5 py-0.5 text-[10px] font-medium text-gold-600">
                                    갱신형
                                  </span>
                                )}
                              </div>
                              <strong className="text-sm text-brand-900">
                                {formatManWon(cov.amount)}
                              </strong>
                            </div>
                            <p className="mt-1.5 text-stone-700">{cov.summary}</p>
                            {(cov.scopeNote || cov.conditions || cov.coverageMaturity) && (
                              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-stone-500">
                                {cov.coverageMaturity && <span>만기: {cov.coverageMaturity}</span>}
                                {cov.scopeNote && <span>범위: {cov.scopeNote}</span>}
                                {cov.conditions && <span>주의: {cov.conditions}</span>}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}