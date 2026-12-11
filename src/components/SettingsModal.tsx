import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Check,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Loader2,
  RefreshCw,
  Share2,
  ShieldAlert,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import {
  APP_CREATOR,
  APP_LAST_UPDATED,
  APP_NAME,
  APP_VERSION
} from '../constants/appInfo';
import { db, exportAllData, importAllData } from '../db/database';
import {
  FALLBACK_MODEL_OPTIONS,
  fetchAvailableGeminiModels,
  getSavedApiKey,
  getSavedModel,
  saveApiKey,
  saveModel,
  type GeminiModelOption
} from '../services/apiKeyStorage';
import type { AppBackupData } from '../types/insurance';

interface SettingsModalProps {
  onClose: () => void;
  onDataImported: () => void;
}

const AI_STUDIO_KEY_URL = 'https://aistudio.google.com/apikey';

export function SettingsModal({ onClose, onDataImported }: SettingsModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [apiKey, setApiKey] = useState<string>(getSavedApiKey());
  const [showKey, setShowKey] = useState<boolean>(false);
  const [showGuide, setShowGuide] = useState<boolean>(!getSavedApiKey());
  const [model, setModel] = useState<string>(getSavedModel());
  const [modelOptions, setModelOptions] = useState<GeminiModelOption[]>(FALLBACK_MODEL_OPTIONS);
  const [isLoadingModels, setIsLoadingModels] = useState<boolean>(false);
  const [modelFetchMsg, setModelFetchMsg] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<boolean>(false);
  const [backupMessage, setBackupMessage] = useState<string>('');
  const [dbStats, setDbStats] = useState<{
    profiles: number;
    policies: number;
    coverages: number;
  }>({ profiles: 0, policies: 0, coverages: 0 });

  useEffect(() => {
    const loadStats = async () => {
      const [profiles, policies, coverages] = await Promise.all([
        db.profiles.count(),
        db.policies.count(),
        db.coverages.count()
      ]);
      setDbStats({ profiles, policies, coverages });
    };
    void loadStats();
  }, [backupMessage]);

  const handleSaveAiConfig = () => {
    saveApiKey(apiKey);
    saveModel(model);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleFetchModels = async () => {
    setIsLoadingModels(true);
    setModelFetchMsg('');
    try {
      const liveModels = await fetchAvailableGeminiModels(apiKey);
      setModelOptions(liveModels);
      if (!liveModels.some((m) => m.id === model) && liveModels.length > 0) {
        setModel(liveModels[0].id);
      }
      setModelFetchMsg(`연결 확인 완료! 사용 가능한 모델 ${liveModels.length}개를 불러왔습니다.`);
    } catch (err: unknown) {
      setModelFetchMsg(
        err instanceof Error ? err.message : '모델 목록을 불러오지 못했습니다.'
      );
    } finally {
      setIsLoadingModels(false);
    }
  };

  const buildBackupBlob = async () => {
    const data = await exportAllData();
    const fileName = `insurance-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const jsonString = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    return { data, fileName, blob };
  };

  const handleExportJson = async () => {
    const { data, fileName, blob } = await buildBackupBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMessage(
      `파일 저장 완료 (${fileName}): 프로필 ${data.profiles.length}명 · 증권 ${data.policies.length}건`
    );
  };

  const handleShareJson = async () => {
    const { data, fileName, blob } = await buildBackupBlob();
    const file = new File([blob], fileName, { type: 'application/json' });

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      (!navigator.canShare || navigator.canShare({ files: [file] }))
    ) {
      try {
        await navigator.share({
          title: 'AI 보험 보장분석기 데이터 백업',
          text: `프로필 ${data.profiles.length}명 · 증권 ${data.policies.length}건 백업 파일`,
          files: [file]
        });
        setBackupMessage('백업 파일 공유를 완료했습니다.');
        return;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    await handleExportJson();
    setBackupMessage(
      '현재 브라우저는 직접 파일 공유를 지원하지 않아 다운로드 폴더에 자동 저장했습니다. 저장된 JSON을 구글 드라이브나 카톡으로 옮겨 주세요.'
    );
  };

  const handleImportJson = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as AppBackupData;
      const ok = window.confirm(
        `백업 파일(프로필 ${parsed.profiles?.length ?? 0}명, 증권 ${parsed.policies?.length ?? 0}건)을 복원할까요?\n현재 브라우저의 기존 데이터는 덮어씌워집니다.`
      );
      if (!ok) return;

      await importAllData(parsed);
      setBackupMessage('JSON 백업 데이터 복원이 완료되었습니다.');
      onDataImported();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'JSON 복원 중 오류가 발생했습니다.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleResetAllData = async () => {
    const ok = window.confirm(
      '저장된 모든 가족 프로필, 보험 증권, 특약 데이터를 영구 삭제할까요?\n(API 키 설정은 유지됩니다. 실행 전 JSON 백업을 권장합니다.)'
    );
    if (!ok) return;

    await db.transaction('rw', db.profiles, db.policies, db.coverages, async () => {
      await db.coverages.clear();
      await db.policies.clear();
      await db.profiles.clear();
    });
    setBackupMessage('모든 보험 데이터가 초기화되었습니다.');
    onDataImported();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-border-subtle bg-surface shadow-xl">
        {/* 헤더 */}
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <h2 className="text-base font-bold text-stone-900">AI 키 설정 및 데이터 백업</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 스크롤 본문 */}
        <div className="space-y-6 overflow-y-auto p-5 text-sm">
          {/* 1. Gemini API 키 설정 + 발급 가이드 + 바로가기 */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-stone-900">
                <KeyRound className="h-4 w-4 text-brand-700" />
                <span>Gemini API 키 설정</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowGuide((prev) => !prev)}
                  className="flex items-center gap-1 rounded-lg bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-600 hover:bg-stone-200"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  <span>{showGuide ? '발급 방법 접기' : '발급 방법 보기'}</span>
                </button>
                <a
                  href={AI_STUDIO_KEY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700 hover:bg-brand-100"
                >
                  <span>Google AI Studio 바로가기</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            {showGuide && (
              <div className="rounded-xl border border-brand-100 bg-brand-50/60 p-3.5 text-xs text-stone-700">
                <p className="font-bold text-brand-900">무료 Gemini API 키 발급 방법 (1분 소요)</p>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 leading-relaxed">
                  <li>
                    우측 상단 <strong>Google AI Studio 바로가기</strong> 버튼을 눌러 구글 계정으로 로그인합니다.
                  </li>
                  <li>
                    <strong>Create API key (API 키 만들기)</strong> 버튼을 눌러 새 키를 생성한 뒤 복사합니다.
                  </li>
                  <li>
                    아래 입력창에 붙여넣고 <strong>실시간 모델 조회 → 설정 저장</strong>을 누르면 완료됩니다.
                  </li>
                </ol>
              </div>
            )}

            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AIzaSy... 형태의 Gemini API Key 붙여넣기"
                className="w-full rounded-lg border border-stone-300 py-2 pr-10 pl-3 text-xs focus:border-brand-700 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-stone-400 hover:text-stone-700"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <div className="space-y-2 rounded-xl bg-canvas p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-700">AI 분석 모델 선택</span>
                <button
                  type="button"
                  onClick={() => void handleFetchModels()}
                  disabled={isLoadingModels || !apiKey.trim()}
                  className="flex items-center gap-1 rounded-lg border border-brand-700 bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-40"
                >
                  {isLoadingModels ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" />
                  )}
                  <span>연결 확인 & 실시간 모델 조회</span>
                </button>
              </div>

              <select
                value={modelOptions.some((m) => m.id === model) ? model : '__custom__'}
                onChange={(e) => {
                  if (e.target.value !== '__custom__') {
                    setModel(e.target.value);
                  }
                }}
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs focus:border-brand-700 focus:outline-none"
              >
                {modelOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.displayName}
                  </option>
                ))}
                {!modelOptions.some((m) => m.id === model) && (
                  <option value="__custom__">직접 입력: {model}</option>
                )}
              </select>

              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="모델 ID 직접 입력 (예: gemini-3.5-flash-lite)"
                className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700 focus:border-brand-700 focus:outline-none"
              />

              {modelFetchMsg && (
                <p className="text-[11px] font-medium text-brand-700">{modelFetchMsg}</p>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1 text-[11px] text-stone-500">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-gold-600" />
                키는 기기 localStorage에만 저장되며 백업 JSON에 미포함됩니다.
              </p>
              <button
                type="button"
                onClick={handleSaveAiConfig}
                className="flex shrink-0 items-center gap-1 rounded-lg bg-brand-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700"
              >
                {savedNotice && <Check className="h-3.5 w-3.5" />}
                <span>{savedNotice ? '저장됨' : '설정 저장'}</span>
              </button>
            </div>
          </div>

          {/* 2. 로컬 DB 백업·공유·복원·초기화 */}
          <div className="space-y-3 border-t border-border-subtle pt-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-bold text-stone-900">
                <Database className="h-4 w-4 text-brand-700" />
                <span>데이터 백업 및 기기 간 동기화 (JSON)</span>
              </div>
              <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-600">
                프로필 {dbStats.profiles} · 증권 {dbStats.policies} · 특약 {dbStats.coverages}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-stone-500">
              모든 데이터는 외부 서버가 아닌 현재 기기에만 저장됩니다. 기기 변경이나 브라우저 캐시 삭제에 대비해 <strong>구글 드라이브·카카오톡 나에게 보내기</strong>로 주기적으로 백업하세요.
            </p>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleExportJson()}
                className="flex items-center justify-center gap-2 rounded-xl border border-brand-700 bg-brand-50 py-2.5 text-xs font-semibold text-brand-900 hover:bg-brand-100"
              >
                <Download className="h-4 w-4" />
                JSON 파일 저장 (다운로드)
              </button>

              <button
                type="button"
                onClick={() => void handleShareJson()}
                className="flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-gold-100/70 py-2.5 text-xs font-semibold text-stone-900 hover:bg-gold-100"
              >
                <Share2 className="h-4 w-4 text-gold-600" />
                카톡·구글 드라이브 공유
              </button>

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <Upload className="h-4 w-4" />
                JSON 백업 불러오기 (복원)
              </button>

              <button
                type="button"
                onClick={() => void handleResetAllData()}
                className="flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/70 py-2.5 text-xs font-semibold text-gap-short hover:bg-rose-100"
              >
                <Trash2 className="h-4 w-4" />
                전체 데이터 초기화
              </button>

              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                onChange={(e) => void handleImportJson(e)}
                className="hidden"
              />
            </div>

            {backupMessage && (
              <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-gap-ok">
                {backupMessage}
              </p>
            )}
          </div>

          {/* 3. 앱 버전 및 제작자 정보 */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-4 text-[11px] text-stone-500">
            <span>
              {APP_NAME} <strong className="text-brand-700">{APP_VERSION}</strong> · 업데이트{' '}
              {APP_LAST_UPDATED}
            </span>
            <span className="font-semibold text-stone-600">{APP_CREATOR}</span>
          </div>
        </div>
      </div>
    </div>
  );
}