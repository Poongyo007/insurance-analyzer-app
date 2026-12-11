import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Activity,
  FilePlus2,
  Home,
  Printer,
  Search,
  Settings,
  Shield,
  Sparkles,
  UserCog,
  UserPlus
} from 'lucide-react';
import { AiReportSection } from './components/AiReportSection';
import { ClaimFinderSection } from './components/ClaimFinderSection';
import { GapAnalysisSection } from './components/GapAnalysisSection';
import { HouseholdDashboardSection } from './components/HouseholdDashboardSection';
import { OverviewCards } from './components/OverviewCards';
import { PaymentTimelineSection } from './components/PaymentTimelineSection';
import { PolicyListSection } from './components/PolicyListSection';
import { PrintReportView } from './components/PrintReportView';
import { ProfileModal } from './components/ProfileModal';
import { SettingsModal } from './components/SettingsModal';
import { UploadPolicyModal } from './components/UploadPolicyModal';
import {
  APP_CREATOR,
  APP_LAST_UPDATED,
  APP_NAME,
  APP_VERSION
} from './constants/appInfo';
import { db, deletePolicyWithCoverages } from './db/database';
import { getCachedAiReport } from './services/aiReportGenerator';
import type { CanonicalCategory, CoverageItem, Policy, Profile } from './types/insurance';
import { buildInsuranceAnalysis, getHouseholdLabel } from './utils/analyzer';

type ActiveTab = 'gap' | 'timeline' | 'policies' | 'claim' | 'household' | 'report';
type JumpTarget = 'alerts' | 'recommendations' | null;

export default function App() {
  const profiles = useLiveQuery(() => db.profiles.orderBy('id').toArray(), []);
  const allPolicies = useLiveQuery(() => db.policies.toArray(), []);
  const allCoverages = useLiveQuery(() => db.coverages.toArray(), []);

  const [selectedProfileId, setSelectedProfileId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('gap');
  const [renewalInflationPercent, setRenewalInflationPercent] = useState<number>(0);

  const [pendingJump, setPendingJump] = useState<JumpTarget>(null);
  const [highlightedTarget, setHighlightedTarget] = useState<JumpTarget>(null);
  const [aiReportRevision, setAiReportRevision] = useState<number>(0);

  const [showUploadModal, setShowUploadModal] = useState<boolean>(false);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [profileModalState, setProfileModalState] = useState<{
    open: boolean;
    editing: Profile | null;
  }>({ open: false, editing: null });

  useEffect(() => {
    if (!profiles) return;
    if (profiles.length === 0) {
      setSelectedProfileId(null);
      return;
    }
    const exists = profiles.some((p) => p.id === selectedProfileId);
    if (!exists && profiles[0].id !== undefined) {
      setSelectedProfileId(profiles[0].id);
    }
  }, [profiles, selectedProfileId]);

  useEffect(() => {
    if (!pendingJump) return;

    const elementId =
      pendingJump === 'alerts'
        ? 'section-alerts-report'
        : 'section-ai-recommendations';

    const frameId = window.requestAnimationFrame(() => {
      const el = document.getElementById(elementId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setHighlightedTarget(pendingJump);
      setPendingJump(null);
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [activeTab, pendingJump]);

  useEffect(() => {
    if (!highlightedTarget) return;
    const timer = window.setTimeout(() => setHighlightedTarget(null), 2200);
    return () => window.clearTimeout(timer);
  }, [highlightedTarget]);

  const currentProfile = useMemo(
    () => profiles?.find((p) => p.id === selectedProfileId) ?? null,
    [profiles, selectedProfileId]
  );

  const existingHouseholds = useMemo(() => {
    if (!profiles) return [];
    return Array.from(new Set(profiles.map((p) => getHouseholdLabel(p))));
  }, [profiles]);

  const policies = useMemo(() => {
    if (selectedProfileId === null || !allPolicies) return [] as Policy[];
    return allPolicies.filter((p) => p.profileId === selectedProfileId);
  }, [allPolicies, selectedProfileId]);

  const coverages = useMemo(() => {
    if (selectedProfileId === null || !allCoverages) return [] as CoverageItem[];
    return allCoverages.filter((c) => c.profileId === selectedProfileId);
  }, [allCoverages, selectedProfileId]);

  const analysisReport = useMemo(() => {
    if (!currentProfile) return null;
    return buildInsuranceAnalysis(
      currentProfile,
      policies,
      coverages,
      renewalInflationPercent
    );
  }, [currentProfile, policies, coverages, renewalInflationPercent]);

  const cachedAiRecommendations = useMemo(() => {
    if (!currentProfile?.id) return null;
    const cached = getCachedAiReport(currentProfile.id);
    return cached ? cached.recommendedAdditions : null;
  }, [currentProfile?.id, aiReportRevision]);

  const handleJumpToAlerts = () => {
    setActiveTab('policies');
    setPendingJump('alerts');
  };

  const handleJumpToRecommendations = () => {
    setActiveTab('report');
    setPendingJump('recommendations');
  };

  const handleUpdateTarget = async (category: CanonicalCategory, newAmount: number) => {
    if (!currentProfile?.id) return;
    const nextTargets = {
      ...(currentProfile.customTargets ?? {}),
      [category]: newAmount
    };
    await db.profiles.update(currentProfile.id, {
      customTargets: nextTargets,
      updatedAt: new Date().toISOString()
    });
  };

  const handleDeletePolicy = async (policyId: number) => {
    await deletePolicyWithCoverages(policyId);
  };

  const handleUpdatePolicy = async (policy: Policy) => {
    if (!policy.id) return;
    await db.policies.put(policy);
  };

  const handleUpdateCoverage = async (coverage: CoverageItem) => {
    if (!coverage.id) return;
    await db.coverages.put(coverage);
  };

  const tabs: Array<{
    id: ActiveTab;
    label: string;
    icon?: 'ai' | 'search' | 'home';
  }> = [
    { id: 'gap', label: '과부족 분석' },
    { id: 'timeline', label: '납입 만기·인상 예측' },
    { id: 'policies', label: `보유 증권·진단 (${policies.length})` },
    { id: 'claim', label: '청구 빠른 검색', icon: 'search' },
    { id: 'household', label: `가구별 합산 (${existingHouseholds.length}세대)`, icon: 'home' },
    { id: 'report', label: 'AI 종합 리포트', icon: 'ai' }
  ];

  return (
    <>
      <div className="no-print flex min-h-screen flex-col bg-canvas text-stone-900">
        {/* 상단 딥 인디고 네비게이션 바 */}
        <header className="sticky top-0 z-30 border-b border-brand-950/20 bg-brand-900 text-white shadow-sm">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-700 text-gold-500 shadow-inner">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-extrabold tracking-tight sm:text-lg">
                    {APP_NAME}
                  </h1>
                  <span className="rounded-md bg-brand-950/70 px-1.5 py-0.5 text-[10px] font-bold text-gold-100">
                    {APP_VERSION}
                  </span>
                </div>
                <p className="hidden text-[11px] text-brand-100/80 sm:block">
                  증권 PDF 기반 과부족 진단 & 납입 만기 관리
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {profiles && profiles.length > 0 && (
                <div className="flex items-center rounded-xl bg-brand-950/60 p-1">
                  <select
                    value={selectedProfileId ?? ''}
                    onChange={(e) => setSelectedProfileId(Number(e.target.value))}
                    className="rounded-lg bg-transparent px-2.5 py-1 text-xs font-semibold text-white focus:outline-none sm:text-sm"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id} className="text-stone-900">
                        [{getHouseholdLabel(p)}] {p.name} (
                        {new Date().getFullYear() - p.birthYear}세·
                        {p.gender === 'M' ? '남' : '여'})
                      </option>
                    ))}
                  </select>
                  {currentProfile && (
                    <button
                      type="button"
                      onClick={() =>
                        setProfileModalState({ open: true, editing: currentProfile })
                      }
                      className="rounded-lg p-1.5 text-brand-100 hover:bg-brand-700"
                      title="현재 프로필 수정 / 건강검진 JSON 연동"
                    >
                      <UserCog className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setProfileModalState({ open: true, editing: null })}
                    className="rounded-lg p-1.5 text-brand-100 hover:bg-brand-700"
                    title="가족 프로필 추가"
                  >
                    <UserPlus className="h-4 w-4" />
                  </button>
                </div>
              )}

              {currentProfile && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowUploadModal(true)}
                    className="flex items-center gap-1.5 rounded-xl bg-gold-500 px-3.5 py-2 text-xs font-bold text-brand-950 shadow-xs transition hover:bg-gold-600 hover:text-white sm:text-sm"
                  >
                    <FilePlus2 className="h-4 w-4" />
                    <span>증권 PDF 추가</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex items-center gap-1.5 rounded-xl bg-brand-950/50 px-3 py-2 text-xs font-semibold text-brand-100 transition hover:bg-brand-700 hover:text-white"
                    title="상담 방어용 A4 리포트 인쇄 / PDF 저장"
                  >
                    <Printer className="h-4 w-4" />
                    <span className="hidden md:inline">A4 인쇄</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                className="rounded-xl bg-brand-950/50 p-2 text-brand-100 transition hover:bg-brand-700 hover:text-white"
                title="API 키 및 백업 설정"
              >
                <Settings className="h-5 w-5" />
              </button>
            </div>
          </div>
        </header>

        {/* 메인 콘텐츠 컨테이너 */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-10 sm:px-6">
          {!profiles || !allPolicies || !allCoverages ? (
            <div className="py-20 text-center text-sm text-stone-500">
              로컬 데이터베이스 불러오는 중...
            </div>
          ) : profiles.length === 0 ? (
            <div className="mx-auto mt-10 max-w-xl rounded-3xl border border-border-subtle bg-surface p-8 text-center shadow-sm">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
                <Shield className="h-8 w-8" />
              </div>
              <h2 className="mt-4 text-xl font-extrabold text-stone-900">
                가족 프로필을 만들고 보험 분석을 시작하세요
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-stone-600">
                출생연도·성별·거주 세대를 입력하면 맞춤 권장 보장 기준이 자동 설정되며,
                보험사 공식 PDF 증권을 올리는 즉시 과부족과 납입 만기를 계산해 드립니다.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setProfileModalState({ open: true, editing: null })}
                  className="flex items-center gap-2 rounded-xl bg-brand-900 px-5 py-3 text-sm font-bold text-white hover:bg-brand-700"
                >
                  <UserPlus className="h-4 w-4" />
                  첫 프로필 만들기
                </button>
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(true)}
                  className="flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <Settings className="h-4 w-4" />
                  API 키 설정 / JSON 복원
                </button>
              </div>
            </div>
          ) : (
            analysisReport && (
              <div className="space-y-6">
                {/* 건강검진 JSON 연동 활성화 배너 */}
                {currentProfile?.healthLink && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-gold-100/50 px-4 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <Activity className="h-4 w-4 text-gold-600" />
                      <strong className="text-stone-900">
                        건강검진 연동 중 ({currentProfile.healthLink.latestCheckupDate ?? '최신'})
                      </strong>
                      {currentProfile.healthLink.findings.length > 0 ? (
                        <span className="text-stone-700">
                          주의 수치 {currentProfile.healthLink.findings.length}건(
                          {currentProfile.healthLink.findings.map((f) => f.label).join(', ')}) 반영되어 관련 권장 기준이 상향되었습니다.
                        </span>
                      ) : (
                        <span className="text-gap-ok">특이 위험 수치 없음 (표준 권장 기준 적용)</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setProfileModalState({ open: true, editing: currentProfile })
                      }
                      className="font-bold text-brand-700 underline"
                    >
                      연동 관리
                    </button>
                  </div>
                )}

                {/* 상단 KPI 5개 요약 카드 */}
                <OverviewCards
                  report={analysisReport}
                  aiRecommendations={cachedAiRecommendations}
                  onClickAlerts={handleJumpToAlerts}
                  onClickRecommendations={handleJumpToRecommendations}
                />

                {/* 6개 독립 탭 네비게이션 */}
                <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle pb-3">
                  {tabs.map((tab) => {
                    const isAi = tab.icon === 'ai';
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                          activeTab === tab.id
                            ? isAi
                              ? 'bg-gold-500 text-brand-950 shadow-xs'
                              : 'bg-brand-900 text-white shadow-xs'
                            : isAi
                              ? 'border border-amber-300 bg-gold-100/70 text-brand-950 hover:bg-gold-100'
                              : 'bg-surface text-stone-600 hover:bg-stone-100'
                        }`}
                      >
                        {tab.icon === 'ai' && <Sparkles className="h-3.5 w-3.5" />}
                        {tab.icon === 'search' && <Search className="h-3.5 w-3.5" />}
                        {tab.icon === 'home' && <Home className="h-3.5 w-3.5" />}
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* 탭별 독립 본문 */}
                {activeTab === 'gap' && (
                  <GapAnalysisSection
                    report={analysisReport}
                    onUpdateTarget={handleUpdateTarget}
                  />
                )}

                {activeTab === 'timeline' && (
                  <PaymentTimelineSection
                    report={analysisReport}
                    renewalInflationPercent={renewalInflationPercent}
                    onChangeInflation={setRenewalInflationPercent}
                  />
                )}

                {activeTab === 'policies' && (
                  <PolicyListSection
                    report={analysisReport}
                    policies={policies}
                    coverages={coverages}
                    highlightAlerts={highlightedTarget === 'alerts'}
                    onDeletePolicy={handleDeletePolicy}
                    onUpdatePolicy={handleUpdatePolicy}
                    onUpdateCoverage={handleUpdateCoverage}
                  />
                )}

                {activeTab === 'claim' && currentProfile && (
                  <ClaimFinderSection
                    profileName={currentProfile.name}
                    policies={policies}
                    coverages={coverages}
                  />
                )}

                {activeTab === 'household' && (
                  <HouseholdDashboardSection
                    profiles={profiles}
                    allPolicies={allPolicies}
                    allCoverages={allCoverages}
                    onSelectProfile={(pid) => {
                      setSelectedProfileId(pid);
                      setActiveTab('gap');
                    }}
                  />
                )}

                {activeTab === 'report' && (
                  <AiReportSection
                    report={analysisReport}
                    policies={policies}
                    coverages={coverages}
                    highlightRecommendations={highlightedTarget === 'recommendations'}
                    onReportGenerated={() => setAiReportRevision((prev) => prev + 1)}
                    onOpenSettings={() => setShowSettingsModal(true)}
                  />
                )}
              </div>
            )
          )}
        </main>

        {/* 전 화면 공통 하단 푸터 (버전 · 최신 업데이트 날짜 · Made by Jay) */}
        <footer className="mt-auto border-t border-border-subtle bg-surface/70 py-5 text-center text-xs text-stone-500">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-center gap-1 px-4 sm:flex-row sm:gap-2">
            <span className="font-semibold text-stone-700">
              {APP_NAME} <strong className="text-brand-700">{APP_VERSION}</strong>
            </span>
            <span className="hidden text-stone-300 sm:inline">|</span>
            <span>최신 업데이트: {APP_LAST_UPDATED}</span>
            <span className="hidden text-stone-300 sm:inline">|</span>
            <span className="font-semibold text-stone-600">{APP_CREATOR}</span>
          </div>
        </footer>

        {showUploadModal && currentProfile?.id && (
          <UploadPolicyModal
            profileId={currentProfile.id}
            profileName={currentProfile.name}
            onClose={() => setShowUploadModal(false)}
            onOpenSettings={() => {
              setShowUploadModal(false);
              setShowSettingsModal(true);
            }}
            onSuccess={() => {}}
          />
        )}

        {profileModalState.open && (
          <ProfileModal
            existingProfile={profileModalState.editing}
            existingHouseholds={existingHouseholds}
            onClose={() => setProfileModalState({ open: false, editing: null })}
            onSaved={(savedId) => {
              setSelectedProfileId(savedId);
              setProfileModalState({ open: false, editing: null });
            }}
            onDeleted={() => setSelectedProfileId(null)}
          />
        )}

        {showSettingsModal && (
          <SettingsModal
            onClose={() => setShowSettingsModal(false)}
            onDataImported={() => setSelectedProfileId(null)}
          />
        )}
      </div>

      {analysisReport && (
        <PrintReportView report={analysisReport} policies={policies} />
      )}
    </>
  );
}