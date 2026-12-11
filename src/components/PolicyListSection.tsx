import { useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Pencil,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import { BASE_BENCHMARKS, CATEGORY_MAP } from '../constants/benchmarks';
import type {
  CanonicalCategory,
  CoverageItem,
  Policy,
  ScopeTier
} from '../types/insurance';
import {
  formatKRW,
  formatManWon,
  type InsuranceAnalysisReport
} from '../utils/analyzer';

interface PolicyListSectionProps {
  report: InsuranceAnalysisReport;
  policies: Policy[];
  coverages: CoverageItem[];
  highlightAlerts?: boolean;
  onDeletePolicy: (policyId: number) => Promise<void>;
  onUpdatePolicy: (policy: Policy) => Promise<void>;
  onUpdateCoverage: (coverage: CoverageItem) => Promise<void>;
}

export function PolicyListSection({
  report,
  policies,
  coverages,
  highlightAlerts = false,
  onDeletePolicy,
  onUpdatePolicy,
  onUpdateCoverage
}: PolicyListSectionProps) {
  const [expandedPolicyId, setExpandedPolicyId] = useState<number | null>(null);

  const [editingPolicyId, setEditingPolicyId] = useState<number | null>(null);
  const [policyForm, setPolicyForm] = useState<{
    monthlyPremium: string;
    paymentEndDate: string;
    maturityDescription: string;
  }>({ monthlyPremium: '', paymentEndDate: '', maturityDescription: '' });

  const [editingCovId, setEditingCovId] = useState<number | null>(null);
  const [covForm, setCovForm] = useState<{
    originalName: string;
    category: CanonicalCategory;
    amountMan: string;
    scopeTier: ScopeTier;
    summary: string;
  }>({
    originalName: '',
    category: 'other',
    amountMan: '0',
    scopeTier: 'na',
    summary: ''
  });

  const startEditPolicy = (policy: Policy) => {
    if (!policy.id) return;
    setEditingPolicyId(policy.id);
    setPolicyForm({
      monthlyPremium: String(policy.monthlyPremium),
      paymentEndDate: policy.paymentEndDate,
      maturityDescription: policy.maturityDescription
    });
  };

  const saveEditPolicy = async (policy: Policy) => {
    await onUpdatePolicy({
      ...policy,
      monthlyPremium: Math.max(0, Math.round(Number(policyForm.monthlyPremium) || 0)),
      paymentEndDate: policyForm.paymentEndDate.trim() || policy.paymentEndDate,
      maturityDescription: policyForm.maturityDescription.trim() || policy.maturityDescription,
      updatedAt: new Date().toISOString()
    });
    setEditingPolicyId(null);
  };

  const startEditCoverage = (cov: CoverageItem) => {
    if (!cov.id) return;
    setEditingCovId(cov.id);
    setCovForm({
      originalName: cov.originalName,
      category: cov.category,
      amountMan: String(Math.round(cov.amount / 10_000)),
      scopeTier: cov.scopeTier,
      summary: cov.summary
    });
  };

  const saveEditCoverage = async (cov: CoverageItem) => {
    await onUpdateCoverage({
      ...cov,
      originalName: covForm.originalName.trim() || cov.originalName,
      category: covForm.category,
      amount: Math.max(0, Math.round(Number(covForm.amountMan) || 0)) * 10_000,
      scopeTier: covForm.scopeTier,
      summary: covForm.summary.trim() || cov.summary,
      isEdited: true
    });
    setEditingCovId(null);
  };

  return (
    <section className="space-y-6">
      {/* 1. 연령·성별 맞춤 누락 추천 및 리스크 진단 알림 (상단 알림 카드 클릭 이동 지점) */}
      <div
        id="section-alerts-report"
        className={`scroll-mt-24 rounded-2xl border bg-surface p-5 shadow-xs transition-all duration-500 ${
          highlightAlerts
            ? 'border-gap-short ring-2 ring-gap-short/50 ring-offset-2'
            : 'border-border-subtle'
        }`}
      >
        <div className="mb-4 flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-gold-600" />
          <div>
            <h2 className="text-base font-bold text-stone-900">
              맞춤 보장 진단 및 누락 추천 리포트
            </h2>
            <p className="text-xs text-stone-500">
              {report.profileAge}세 {report.profile.gender === 'M' ? '남성' : '여성'} ·{' '}
              {report.profile.isDriver ? '운전자' : '비운전자'} ·{' '}
              {report.profile.hasDependents ? '부양가족 있음' : '부양가족 없음'} 기준
            </p>
          </div>
        </div>

        {report.alerts.length === 0 ? (
          <div className="rounded-xl bg-emerald-50 p-4 text-sm text-gap-ok">
            현재 연령·성별 기준에서 긴급하게 누락되거나 중복된 항목이 없습니다.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {report.alerts.map((alert) => {
              const style =
                alert.severity === 'high'
                  ? 'border-rose-200 bg-rose-50/70 text-stone-900'
                  : alert.severity === 'medium'
                    ? 'border-amber-200 bg-gold-100/50 text-stone-900'
                    : 'border-border-subtle bg-canvas text-stone-800';

              return (
                <div key={alert.id} className={`rounded-xl border p-4 ${style}`}>
                  <div className="flex items-start gap-2">
                    {alert.severity === 'high' ? (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-gap-short" />
                    ) : (
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
                    )}
                    <div>
                      <h3 className="text-sm font-bold">{alert.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-stone-600">
                        {alert.description}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. 등록된 보험 증권 상세 목록 & 특약 편집 */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-stone-900">
          보유 보험 증권 상세 ({policies.length}건)
        </h2>

        {policies.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-surface p-10 text-center text-sm text-stone-500">
            아직 등록된 보험 증권이 없습니다. 상단의 <strong>+ 증권 PDF 추가</strong> 버튼을 눌러 분석을 시작하세요.
          </div>
        ) : (
          policies.map((policy) => {
            const pid = policy.id ?? -1;
            const isExpanded = expandedPolicyId === pid;
            const isEditingPolicy = editingPolicyId === pid;
            const policyCoverages = coverages.filter((c) => c.policyId === pid);

            return (
              <div
                key={pid}
                className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-xs"
              >
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-brand-900 px-2 py-0.5 text-xs font-semibold text-white">
                        {policy.insurer}
                      </span>
                      <h3 className="text-sm font-bold text-stone-900 sm:text-base">
                        {policy.productName}
                      </h3>
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] text-stone-600">
                        특약 {policyCoverages.length}개
                      </span>
                    </div>
                    <p className="text-xs text-stone-500">
                      계약일 {policy.contractDate} · 납입종료{' '}
                      <strong className="text-stone-700">{policy.paymentEndDate}</strong> · 보장만기{' '}
                      <strong className="text-stone-700">{policy.maturityDescription}</strong>
                    </p>
                    <p className="text-xs text-brand-700">{policy.aiPolicySummary}</p>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <div className="text-right">
                      <span className="block text-[10px] text-stone-400">월 보험료</span>
                      <strong className="text-base text-stone-900">
                        {formatKRW(policy.monthlyPremium)}
                      </strong>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEditPolicy(policy)}
                        className="rounded-lg p-2 text-stone-400 hover:bg-stone-100 hover:text-brand-700"
                        title="증권 보험료·만기 수정"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            policy.id &&
                            window.confirm(
                              `[${policy.insurer}] ${policy.productName} 증권과 하위 특약을 모두 삭제할까요?`
                            )
                          ) {
                            void onDeletePolicy(policy.id);
                          }
                        }}
                        className="rounded-lg p-2 text-stone-400 hover:bg-rose-50 hover:text-gap-short"
                        title="증권 삭제"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedPolicyId(isExpanded ? null : pid)}
                        className="rounded-lg bg-stone-100 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-200"
                      >
                        {isExpanded ? (
                          <span className="flex items-center gap-1">
                            접기 <ChevronUp className="h-3.5 w-3.5" />
                          </span>
                        ) : (
                          <span className="flex items-center gap-1">
                            특약 보기 <ChevronDown className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {isEditingPolicy && (
                  <div className="border-t border-border-subtle bg-brand-50/50 p-4 text-xs">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <label className="block">
                        <span className="font-semibold text-stone-700">월 보험료 (원)</span>
                        <input
                          type="number"
                          value={policyForm.monthlyPremium}
                          onChange={(e) =>
                            setPolicyForm({ ...policyForm, monthlyPremium: e.target.value })
                          }
                          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5"
                        />
                      </label>
                      <label className="block">
                        <span className="font-semibold text-stone-700">
                          납입 종료 (YYYY-MM 또는 전기납)
                        </span>
                        <input
                          type="text"
                          value={policyForm.paymentEndDate}
                          onChange={(e) =>
                            setPolicyForm({ ...policyForm, paymentEndDate: e.target.value })
                          }
                          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5"
                        />
                      </label>
                      <label className="block">
                        <span className="font-semibold text-stone-700">보장 만기</span>
                        <input
                          type="text"
                          value={policyForm.maturityDescription}
                          onChange={(e) =>
                            setPolicyForm({
                              ...policyForm,
                              maturityDescription: e.target.value
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5"
                        />
                      </label>
                    </div>
                    <div className="mt-3 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingPolicyId(null)}
                        className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-stone-600"
                      >
                        취소
                      </button>
                      <button
                        type="button"
                        onClick={() => void saveEditPolicy(policy)}
                        className="rounded-lg bg-brand-900 px-3 py-1.5 font-semibold text-white"
                      >
                        저장
                      </button>
                    </div>
                  </div>
                )}

                {isExpanded && (
                  <div className="border-t border-border-subtle bg-canvas p-4">
                    <div className="space-y-2">
                      {policyCoverages.map((cov) => {
                        const isEditingCov = editingCovId === cov.id;

                        if (isEditingCov) {
                          return (
                            <div
                              key={cov.id}
                              className="rounded-xl border border-brand-600 bg-surface p-3 text-xs"
                            >
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                                <input
                                  type="text"
                                  value={covForm.originalName}
                                  onChange={(e) =>
                                    setCovForm({ ...covForm, originalName: e.target.value })
                                  }
                                  className="rounded border border-stone-300 px-2 py-1 sm:col-span-2"
                                  placeholder="특약명"
                                />
                                <select
                                  value={covForm.category}
                                  onChange={(e) =>
                                    setCovForm({
                                      ...covForm,
                                      category: e.target.value as CanonicalCategory
                                    })
                                  }
                                  className="rounded border border-stone-300 px-2 py-1"
                                >
                                  {BASE_BENCHMARKS.map((b) => (
                                    <option key={b.category} value={b.category}>
                                      {b.label}
                                    </option>
                                  ))}
                                </select>
                                <div className="flex items-center gap-1">
                                  <input
                                    type="number"
                                    value={covForm.amountMan}
                                    onChange={(e) =>
                                      setCovForm({ ...covForm, amountMan: e.target.value })
                                    }
                                    className="w-full rounded border border-stone-300 px-2 py-1 text-right"
                                  />
                                  <span>만원</span>
                                </div>
                              </div>
                              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-4">
                                <select
                                  value={covForm.scopeTier}
                                  onChange={(e) =>
                                    setCovForm({
                                      ...covForm,
                                      scopeTier: e.target.value as ScopeTier
                                    })
                                  }
                                  className="rounded border border-stone-300 px-2 py-1"
                                >
                                  <option value="na">범위 등급 없음</option>
                                  <option value="broad">범위 상(넓음)</option>
                                  <option value="medium">범위 중</option>
                                  <option value="narrow">범위 하(협소)</option>
                                </select>
                                <input
                                  type="text"
                                  value={covForm.summary}
                                  onChange={(e) =>
                                    setCovForm({ ...covForm, summary: e.target.value })
                                  }
                                  className="rounded border border-stone-300 px-2 py-1 sm:col-span-3"
                                  placeholder="보장 내용 해설"
                                />
                              </div>
                              <div className="mt-2 flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingCovId(null)}
                                  className="flex items-center gap-1 rounded bg-stone-200 px-2.5 py-1 text-stone-700"
                                >
                                  <X className="h-3 w-3" /> 취소
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void saveEditCoverage(cov)}
                                  className="flex items-center gap-1 rounded bg-brand-700 px-2.5 py-1 font-semibold text-white"
                                >
                                  <Check className="h-3 w-3" /> 수정 저장
                                </button>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={cov.id}
                            className="flex flex-col justify-between gap-2 rounded-xl border border-border-subtle bg-surface p-3 text-xs sm:flex-row sm:items-center"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                                  {CATEGORY_MAP[cov.category].label}
                                </span>
                                <span className="font-semibold text-stone-900">
                                  {cov.originalName}
                                </span>
                                {cov.isEdited && (
                                  <span className="text-[10px] text-brand-600">(수동수정)</span>
                                )}
                              </div>
                              <p className="text-stone-600">{cov.summary}</p>
                              {cov.conditions && (
                                <p className="text-[11px] text-gold-600">
                                  주의: {cov.conditions}
                                </p>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center justify-end gap-3">
                              <strong className="text-sm text-brand-900">
                                {formatManWon(cov.amount)}
                              </strong>
                              <button
                                type="button"
                                onClick={() => startEditCoverage(cov)}
                                className="rounded p-1.5 text-stone-400 hover:bg-stone-100 hover:text-brand-700"
                                title="특약 오인식 수동 수정"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}