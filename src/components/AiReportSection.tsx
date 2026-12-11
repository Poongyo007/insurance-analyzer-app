import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wallet
} from 'lucide-react';
import {
  generateAiComprehensiveReport,
  getCachedAiReport,
  type AiComprehensiveReport
} from '../services/aiReportGenerator';
import { getSavedApiKey } from '../services/apiKeyStorage';
import type { CoverageItem, Policy } from '../types/insurance';
import type { InsuranceAnalysisReport } from '../utils/analyzer';

interface AiReportSectionProps {
  report: InsuranceAnalysisReport;
  policies: Policy[];
  coverages: CoverageItem[];
  highlightRecommendations?: boolean;
  onReportGenerated?: () => void;
  onOpenSettings: () => void;
}

const GRADE_STYLE: Record<AiComprehensiveReport['grade'], string> = {
  S: 'bg-emerald-500 text-white',
  A: 'bg-brand-700 text-white',
  B: 'bg-gold-500 text-brand-950',
  C: 'bg-gap-over text-white',
  D: 'bg-gap-short text-white'
};

const PRIORITY_STYLE: Record<'긴급' | '권장' | '장기', string> = {
  긴급: 'bg-rose-100 text-gap-short border-rose-200',
  권장: 'bg-gold-100 text-gold-600 border-amber-200',
  장기: 'bg-brand-50 text-brand-700 border-brand-100'
};

export function AiReportSection({
  report,
  policies,
  coverages,
  highlightRecommendations = false,
  onReportGenerated,
  onOpenSettings
}: AiReportSectionProps) {
  const [aiReport, setAiReport] = useState<AiComprehensiveReport | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  const profileId = report.profile.id;
  const hasApiKey = Boolean(getSavedApiKey());

  useEffect(() => {
    setErrorMsg('');
    if (profileId) {
      setAiReport(getCachedAiReport(profileId));
    } else {
      setAiReport(null);
    }
  }, [profileId]);

  const handleGenerate = async () => {
    if (!getSavedApiKey()) {
      setErrorMsg('먼저 설정에서 Gemini API 키를 등록해 주세요.');
      return;
    }
    if (policies.length === 0) {
      setErrorMsg('분석할 보험 증권이 1건 이상 등록되어 있어야 합니다.');
      return;
    }

    setIsGenerating(true);
    setErrorMsg('');
    try {
      const result = await generateAiComprehensiveReport(report, policies, coverages);
      setAiReport(result);
      onReportGenerated?.();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : '리포트 생성 중 오류가 발생했습니다.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyText = async () => {
    if (!aiReport) return;
    const text = [
      `[${report.profile.name}님 AI 보험 보장분석 종합 리포트 - 등급 ${aiReport.grade}]`,
      `한 줄 총평: ${aiReport.headline}`,
      '',
      '■ 3줄 핵심 요약',
      ...aiReport.executiveSummary.map((s, idx) => `${idx + 1}. ${s}`),
      '',
      '■ 강점',
      ...aiReport.strengths.map((s) => `- ${s}`),
      '',
      '■ 약점 및 점검 포인트',
      ...aiReport.weaknesses.map((w) => `- ${w}`),
      '',
      '■ 우선순위 실행 플랜',
      ...aiReport.actionPlan.map(
        (a) => `- [${a.priority}] ${a.title}: ${a.detail} (${a.estimatedImpact})`
      ),
      '',
      '■ 추가 검토 추천 담보',
      ...aiReport.recommendedAdditions.map(
        (r) => `- ${r.name} (${r.suggestedAmount}): ${r.reason}`
      ),
      '',
      '■ 월 보험료 & 납입 만기 전략',
      aiReport.premiumAdvice
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert('클립보드 복사에 실패했습니다.');
    }
  };

  return (
    <section className="space-y-5">
      {/* 상단 생성 컨트롤 배너 */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-brand-900/15 bg-brand-900 p-5 text-white shadow-sm sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-gold-500" />
            <h2 className="text-base font-extrabold sm:text-lg">
              AI 종합 보장분석 리포트
            </h2>
          </div>
          <p className="mt-1 text-xs text-brand-100/90">
            {report.profile.name}님({report.profileAge}세·
            {report.profile.gender === 'M' ? '남' : '여'})의 증권 {policies.length}건,
            과부족 현황, 납입 만기 일정을 종합해 맞춤형 리모델링 가이드를 작성합니다.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {aiReport && (
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="flex items-center gap-1.5 rounded-xl bg-brand-950/60 px-3.5 py-2.5 text-xs font-semibold text-brand-100 hover:bg-brand-700"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? '복사 완료' : '텍스트 복사'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={isGenerating || policies.length === 0}
            className="flex items-center gap-1.5 rounded-xl bg-gold-500 px-4 py-2.5 text-xs font-extrabold text-brand-950 shadow-xs transition hover:bg-gold-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : aiReport ? (
              <RefreshCw className="h-4 w-4" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>
              {isGenerating
                ? 'AI 리포트 작성 중...'
                : aiReport
                  ? 'AI 종합 리포트 다시 생성'
                  : 'AI 종합 리포트 생성'}
            </span>
          </button>
        </div>
      </div>

      {!hasApiKey && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-gold-100/70 p-4 text-xs text-stone-800">
          <span>AI 종합 리포트를 생성하려면 설정에서 Gemini API 키를 먼저 등록해야 합니다.</span>
          <button
            type="button"
            onClick={onOpenSettings}
            className="shrink-0 rounded-lg bg-brand-900 px-3 py-1.5 font-semibold text-white"
          >
            API 키 설정
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-gap-short">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!aiReport ? (
        <div
          id="section-ai-recommendations"
          className={`scroll-mt-24 rounded-2xl border border-dashed bg-surface p-10 text-center transition-all duration-500 ${
            highlightRecommendations
              ? 'border-brand-700 ring-2 ring-brand-700/40 ring-offset-2'
              : 'border-stone-300'
          }`}
        >
          <Sparkles className="mx-auto h-10 w-10 text-gold-500/80" />
          <h3 className="mt-3 text-base font-bold text-stone-900">
            아직 생성된 AI 종합 리포트가 없습니다
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-stone-500">
            상단의 <strong>AI 종합 리포트 생성</strong> 버튼을 누르면 중복 담보 정리,
            좁은 범위 진단비 보완, 증권에 없는 맞춤 추천 담보, 월 보험료 절감 전략까지 한 번에 정리해 드립니다.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* 1. 종합 등급 & 3줄 핵심 요약 */}
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
              <div className="flex items-center gap-3.5">
                <div
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-2xl font-black shadow-xs ${GRADE_STYLE[aiReport.grade]}`}
                >
                  {aiReport.grade}
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-stone-400">
                    종합 보장 등급 · {aiReport.modelUsed}
                  </span>
                  <h3 className="mt-0.5 text-base font-extrabold text-stone-900 sm:text-lg">
                    {aiReport.headline}
                  </h3>
                </div>
              </div>
              <span className="text-[11px] text-stone-400">
                생성일시: {new Date(aiReport.generatedAt).toLocaleString('ko-KR')}
              </span>
            </div>

            <div className="mt-4 space-y-2">
              <p className="text-xs font-bold text-brand-900">3줄 핵심 요약</p>
              <ul className="space-y-1.5 text-sm text-stone-800">
                {aiReport.executiveSummary.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700">
                      {i + 1}
                    </span>
                    <span className="leading-relaxed">{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 2. 강점 vs 약점 2단 비교 */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-emerald-200 bg-surface p-5 shadow-xs">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-gap-ok">
                <CheckCircle2 className="h-4 w-4" />
                <span>잘 구성된 강점</span>
              </div>
              <ul className="space-y-2 text-xs leading-relaxed text-stone-700 sm:text-sm">
                {aiReport.strengths.map((s, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gap-ok" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-rose-200 bg-surface p-5 shadow-xs">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-gap-short">
                <ShieldAlert className="h-4 w-4" />
                <span>보완·정리가 필요한 약점</span>
              </div>
              <ul className="space-y-2 text-xs leading-relaxed text-stone-700 sm:text-sm">
                {aiReport.weaknesses.map((w, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gap-short" />
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 3. 우선순위별 실행 플랜 */}
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs">
            <h3 className="mb-3.5 text-base font-bold text-stone-900">
              우선순위별 실행 플랜 (리모델링 가이드)
            </h3>
            <div className="space-y-3">
              {aiReport.actionPlan.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-border-subtle bg-canvas p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${PRIORITY_STYLE[item.priority]}`}
                    >
                      {item.priority}
                    </span>
                    <h4 className="text-sm font-bold text-stone-900">{item.title}</h4>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-stone-700 sm:text-sm">
                    {item.detail}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-brand-700">
                    기대 효과: {item.estimatedImpact}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 4. 증권에 없는 맞춤 추천 담보(상단 5번 카드 클릭 이동 지점) + 납입 전략 */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div
              id="section-ai-recommendations"
              className={`scroll-mt-24 rounded-2xl border bg-surface p-5 shadow-xs transition-all duration-500 ${
                highlightRecommendations
                  ? 'border-brand-700 ring-2 ring-brand-700/50 ring-offset-2'
                  : 'border-border-subtle'
              }`}
            >
              <div className="mb-3 flex items-center gap-2 text-base font-bold text-stone-900">
                <PlusCircle className="h-4 w-4 text-brand-700" />
                <span>증권에 없는 맞춤 추천 담보</span>
              </div>
              {aiReport.recommendedAdditions.length === 0 ? (
                <p className="text-xs text-stone-500">
                  현재 필수 담보가 대부분 충족되어 추가 권장 항목이 없습니다.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {aiReport.recommendedAdditions.map((rec, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-border-subtle bg-canvas p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-sm text-stone-900">{rec.name}</strong>
                        <span className="rounded-md bg-brand-900 px-2 py-0.5 text-[11px] font-semibold text-white">
                          권장 {rec.suggestedAmount}
                        </span>
                      </div>
                      <p className="mt-1.5 leading-relaxed text-stone-600">{rec.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs">
              <div className="mb-3 flex items-center gap-2 text-base font-bold text-stone-900">
                <Wallet className="h-4 w-4 text-gold-600" />
                <span>월 보험료 & 납입 만기 전략</span>
              </div>
              <p className="whitespace-pre-line text-xs leading-relaxed text-stone-700 sm:text-sm">
                {aiReport.premiumAdvice}
              </p>
              <p className="mt-4 rounded-lg bg-canvas p-3 text-[11px] text-stone-500">
                * 본 AI 리포트는 보유 증권 데이터 기반의 참고용 진단입니다. 실제 특약 해지·감액·신규 가입 전에는 반드시 해당 보험사의 약관 및 해지환급금·면책기간을 최종 확인하세요.
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}