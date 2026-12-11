import { useMemo, useState } from 'react';
import { AlertCircle, Search, ShieldCheck, X } from 'lucide-react';
import { CATEGORY_MAP } from '../constants/benchmarks';
import type { CoverageItem, Policy } from '../types/insurance';
import { formatManWon, searchClaimableCoverages } from '../utils/analyzer';

interface ClaimFinderSectionProps {
  profileName: string;
  policies: Policy[];
  coverages: CoverageItem[];
}

const QUICK_CHIPS: Array<{ label: string; query: string }> = [
  { label: '대장·위 용종', query: '용종' },
  { label: '골절·깁스', query: '골절' },
  { label: '도수치료·MRI', query: '도수치료' },
  { label: '아랫집 누수·배상', query: '누수' },
  { label: '백내장·디스크 수술', query: '백내장' },
  { label: '교통사고(형사)', query: '교통사고' },
  { label: '치아·임플란트', query: '치아' },
  { label: '암·갑상선', query: '암' },
  { label: '뇌·심장 시술', query: '뇌' },
  { label: '치매·간병인', query: '간병' }
];

export function ClaimFinderSection({
  profileName,
  policies,
  coverages
}: ClaimFinderSectionProps) {
  const [query, setQuery] = useState<string>('');

  const matches = useMemo(
    () => searchClaimableCoverages(query, policies, coverages),
    [query, policies, coverages]
  );

  // 정액(비례보상 제외) 매칭 특약 단순 참고 합계
  const fixedPayoutRefSum = useMemo(() => {
    return matches.reduce((sum, m) => {
      const bench = CATEGORY_MAP[m.coverage.category];
      if (bench.isProportional) return sum;
      return sum + m.coverage.amount;
    }, 0);
  }, [matches]);

  const hasProportionalMatch = matches.some(
    (m) => CATEGORY_MAP[m.coverage.category].isProportional
  );

  return (
    <section className="space-y-5">
      {/* 검색 입력 & 원클릭 칩 카드 */}
      <div className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <Search className="h-5 w-5 text-brand-700" />
          <h2 className="text-base font-bold text-stone-900">
            보험금 청구 빠른 검색기 (Claim Finder)
          </h2>
        </div>
        <p className="mt-1 text-xs text-stone-500">
          {profileName}님이 병원 진료나 사고를 겪었을 때 증권 중 어떤 특약으로 청구할 수 있는지 즉시 찾아줍니다.
        </p>

        <div className="relative mt-4">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="증상·치료·사고명 입력 (예: 용종, 골절, 도수치료, 누수, 치아, MRI, 교통사고)"
            className="w-full rounded-xl border border-stone-300 bg-canvas py-3 pr-10 pl-10 text-sm focus:border-brand-700 focus:bg-white focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-stone-400 hover:bg-stone-200 hover:text-stone-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* 자주 찾는 상황 원클릭 버튼 */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip.query}
              type="button"
              onClick={() => setQuery(chip.query)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                query === chip.query
                  ? 'bg-brand-900 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-brand-50 hover:text-brand-700'
              }`}
            >
              #{chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* 검색 결과 영역 */}
      {!query.trim() ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-surface p-10 text-center text-sm text-stone-500">
          위 검색창에 진료명·사고명을 입력하거나 자주 찾는 <strong>#해시태그</strong>를 눌러보세요.
        </div>
      ) : matches.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface p-8 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-stone-400" />
          <p className="mt-2 text-sm font-bold text-stone-800">
            &lsquo;{query}&rsquo;와(과) 연관된 보유 특약을 찾지 못했습니다.
          </p>
          <p className="mt-1 text-xs text-stone-500">
            다른 유사 단어(예: 수술, 실손, 상해)로 검색하거나 보유 증권 탭에서 전체 특약을 확인해 보세요.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* 결과 요약 바 */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50/70 px-4 py-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-brand-900">
              <ShieldCheck className="h-4 w-4 text-brand-700" />
              <span>
                청구 검토 가능 특약 <strong>{matches.length}건</strong> 발견
              </span>
            </div>
            <div className="text-stone-700">
              {fixedPayoutRefSum > 0 && (
                <span>
                  정액 담보 최대 합계 참고:{' '}
                  <strong className="text-brand-900">
                    {formatManWon(fixedPayoutRefSum)}
                  </strong>
                </span>
              )}
              {hasProportionalMatch && (
                <span className="ml-2 rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-gold-600">
                  + 실손·배상 비례보상 별도
                </span>
              )}
            </div>
          </div>

          {/* 매칭 특약 리스트 */}
          <div className="space-y-2.5">
            {matches.map((m, idx) => {
              const bench = CATEGORY_MAP[m.coverage.category];
              return (
                <div
                  key={`${m.coverage.id ?? idx}-${m.policy.id ?? idx}`}
                  className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs"
                >
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-brand-900 px-2 py-0.5 text-[11px] font-bold text-white">
                          {m.policy.insurer}
                        </span>
                        <span className="rounded bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                          {m.matchReason}
                        </span>
                        <span className="rounded bg-stone-100 px-2 py-0.5 text-[11px] text-stone-600">
                          {bench.label}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-stone-900">
                        {m.coverage.originalName}
                      </h3>
                      <p className="text-xs text-stone-500">
                        상품명: {m.policy.productName}
                        {m.coverage.coverageMaturity
                          ? ` · 만기: ${m.coverage.coverageMaturity}`
                          : ''}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="block text-[10px] text-stone-400">
                        {bench.isProportional ? '보장 한도(실비)' : '가입금액'}
                      </span>
                      <strong className="text-base text-brand-900">
                        {formatManWon(m.coverage.amount)}
                      </strong>
                    </div>
                  </div>

                  <p className="mt-2.5 rounded-lg bg-canvas px-3 py-2 text-xs leading-relaxed text-stone-700">
                    {m.coverage.summary}
                  </p>

                  {(m.coverage.conditions || m.coverage.scopeNote) && (
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gold-600">
                      {m.coverage.scopeNote && <span>범위: {m.coverage.scopeNote}</span>}
                      {m.coverage.conditions && (
                        <span>면책·주의사항: {m.coverage.conditions}</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-stone-500">
            * 실제 보험금 지급 여부는 질병코드(KCD), 수술 분류표(1~5종), 면책·감액 기간에 따라 달라지므로 청구 전 해당 보험사 앱이나 고객센터에서 최종 확인하세요.
          </p>
        </div>
      )}
    </section>
  );
}