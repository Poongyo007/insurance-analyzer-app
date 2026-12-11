import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  Lock,
  RotateCcw,
  Trash2,
  X
} from 'lucide-react';
import { db } from '../db/database';
import { getSavedApiKey, getSavedModel } from '../services/apiKeyStorage';
import { analyzeInsuranceDocument } from '../services/geminiParser';
import { PdfPasswordError, processInsuranceFile } from '../services/pdfProcessor';

interface UploadPolicyModalProps {
  profileId: number;
  profileName: string;
  onClose: () => void;
  onOpenSettings: () => void;
  onSuccess: () => void;
}

type QueueStatus =
  | 'pending'
  | 'processing'
  | 'success'
  | 'need_password'
  | 'error'
  | 'skipped';

interface UploadQueueItem {
  uid: string;
  file: File;
  status: QueueStatus;
  password: string; // 개별 암호 (미입력 시 공통 암호 사용)
  message: string;
}

const MAX_FILES = 10;

export function UploadPolicyModal({
  profileId,
  profileName,
  onClose,
  onOpenSettings,
  onSuccess
}: UploadPolicyModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [commonPassword, setCommonPassword] = useState<string>('');
  const [skipDuplicates, setSkipDuplicates] = useState<boolean>(true);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isRunning, setIsRunning] = useState<boolean>(false);

  const hasApiKey = Boolean(getSavedApiKey());
  const currentModel = getSavedModel();

  const addFilesToQueue = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;

    setQueue((prev) => {
      const existingKeys = new Set(prev.map((i) => `${i.file.name}-${i.file.size}`));
      const next = [...prev];

      for (const file of Array.from(fileList)) {
        if (next.length >= MAX_FILES) break;
        const key = `${file.name}-${file.size}`;
        if (existingKeys.has(key)) continue;

        existingKeys.add(key);
        next.push({
          uid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          status: 'pending',
          password: '',
          message: '분석 대기 중'
        });
      }
      return next;
    });

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    addFilesToQueue(e.target.files);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!isRunning) {
      addFilesToQueue(e.dataTransfer.files);
    }
  };

  const updateItem = (uid: string, patch: Partial<UploadQueueItem>) => {
    setQueue((prev) => prev.map((item) => (item.uid === uid ? { ...item, ...patch } : item)));
  };

  const removeItem = (uid: string) => {
    setQueue((prev) => prev.filter((item) => item.uid !== uid));
  };

  /** 선택된 상태의 파일들을 순차적으로 복호화 + AI 분석 + DB 저장 */
  const runBatchAnalyze = async (targetStatuses: QueueStatus[]) => {
    if (!getSavedApiKey()) return;

    const targets = queue.filter((item) => targetStatuses.includes(item.status));
    if (targets.length === 0) return;

    setIsRunning(true);
    let anySucceeded = false;

    for (const target of targets) {
      const effectivePassword = target.password.trim() || commonPassword.trim() || undefined;

      updateItem(target.uid, {
        status: 'processing',
        message: 'PDF 열기 및 핵심 페이지 선별 중...'
      });

      try {
        // 1. PDF 암호 해제 및 핵심 페이지 추출
        const processedDoc = await processInsuranceFile(
          target.file,
          effectivePassword,
          (msg) => updateItem(target.uid, { message: msg })
        );

        // 2. Gemini API 구조화 분석
        const parsed = await analyzeInsuranceDocument(processedDoc, (msg) =>
          updateItem(target.uid, { message: msg })
        );

        // 3. 동일 증권번호 중복 자동 건너뛰기 체크
        if (skipDuplicates && parsed.policy.policyNumber) {
          const existing = await db.policies
            .where('profileId')
            .equals(profileId)
            .filter((p) => p.policyNumber === parsed.policy.policyNumber)
            .first();

          if (existing) {
            updateItem(target.uid, {
              status: 'skipped',
              message: `중복 건너뜀: 이미 등록된 증권번호(${parsed.policy.policyNumber})`
            });
            continue;
          }
        }

        // 4. Dexie 트랜잭션 저장
        updateItem(target.uid, { message: '로컬 데이터베이스 저장 중...' });
        const nowIso = new Date().toISOString();

        await db.transaction('rw', db.policies, db.coverages, async () => {
          const newPolicyId = await db.policies.add({
            ...parsed.policy,
            profileId,
            createdAt: nowIso,
            updatedAt: nowIso
          });

          if (parsed.coverages.length > 0) {
            await db.coverages.bulkAdd(
              parsed.coverages.map((cov) => ({
                ...cov,
                policyId: newPolicyId,
                profileId
              }))
            );
          }
        });

        anySucceeded = true;
        updateItem(target.uid, {
          status: 'success',
          message: `[${parsed.policy.insurer}] ${parsed.policy.productName} · 특약 ${parsed.coverages.length}건 저장 완료`
        });
      } catch (err: unknown) {
        if (err instanceof PdfPasswordError) {
          updateItem(target.uid, {
            status: 'need_password',
            message: err.message
          });
        } else if (err instanceof Error) {
          updateItem(target.uid, {
            status: 'error',
            message: err.message
          });
        } else {
          updateItem(target.uid, {
            status: 'error',
            message: '분석 중 알 수 없는 오류가 발생했습니다.'
          });
        }
      }
    }

    setIsRunning(false);
    if (anySucceeded) {
      onSuccess();
    }
  };

  const pendingCount = queue.filter((i) => i.status === 'pending').length;
  const retryableCount = queue.filter(
    (i) => i.status === 'need_password' || i.status === 'error'
  ).length;
  const successCount = queue.filter((i) => i.status === 'success').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-border-subtle bg-surface shadow-xl">
        {/* 헤더 */}
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-stone-900">
              보험 증권 다중 PDF / 이미지 추가 (최대 {MAX_FILES}개)
            </h2>
            <p className="text-xs text-stone-500">
              대상 프로필: <strong className="text-brand-700">{profileName}</strong> · 사용 모델:{' '}
              <strong className="text-stone-700">{currentModel}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isRunning}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 스크롤 본문 */}
        <div className="space-y-4 overflow-y-auto p-5">
          {!hasApiKey && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-gold-100/70 p-3 text-xs text-stone-800">
              <span>AI 증권 분석을 위해 Gemini API 키 등록이 필요합니다.</span>
              <button
                type="button"
                onClick={onOpenSettings}
                className="shrink-0 rounded-lg bg-brand-900 px-3 py-1.5 font-semibold text-white"
              >
                키 설정하기
              </button>
            </div>
          )}

          {/* 다중 드래그 앤 드롭 영역 */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => !isRunning && fileInputRef.current?.click()}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-5 text-center transition ${
              isDragging
                ? 'border-brand-600 bg-brand-50'
                : 'border-stone-300 bg-canvas hover:border-brand-600/60'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="application/pdf,image/*"
              onChange={handleInputChange}
              className="hidden"
            />
            <FileUp className="mx-auto h-7 w-7 text-brand-700" />
            <p className="mt-2 text-sm font-semibold text-stone-800">
              여러 개의 보험 증권 PDF 또는 캡처 이미지를 한꺼번에 선택/드롭하세요
            </p>
            <p className="mt-1 text-xs text-stone-500">
              현재 {queue.length} / {MAX_FILES}개 선택됨 · 약관 제외 핵심 증권·특약표 자동 선별
            </p>
          </div>

          {/* 공통 비밀번호 & 중복 건너뛰기 옵션 */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-brand-600/25 bg-brand-50/50 p-3.5 sm:grid-cols-2">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-brand-900">
                <Lock className="h-3.5 w-3.5" />
                공통 PDF 암호 (선택 · 생년월일 6자리)
              </label>
              <input
                type="password"
                value={commonPassword}
                onChange={(e) => setCommonPassword(e.target.value)}
                disabled={isRunning}
                placeholder="미리 입력 시 암호화 PDF 전체 자동 해제"
                className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs focus:border-brand-700 focus:outline-none"
              />
            </div>
            <div className="flex flex-col justify-between">
              <label className="flex cursor-pointer items-start gap-2 text-xs text-stone-700">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  disabled={isRunning}
                  className="mt-0.5 h-4 w-4 rounded accent-brand-700"
                />
                <span>
                  <strong className="block text-stone-900">동일 증권번호 자동 건너뛰기</strong>
                  이미 등록된 증권이 섞여 있어도 중복 저장을 방지합니다.
                </span>
              </label>
            </div>
          </div>

          {/* 업로드 파일 큐 리스트 */}
          {queue.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>
                  대기 {pendingCount} · 완료 {successCount}
                  {retryableCount > 0 && ` · 재시도 필요 ${retryableCount}`}
                </span>
                {!isRunning && (
                  <button
                    type="button"
                    onClick={() => setQueue([])}
                    className="text-stone-400 hover:text-gap-short"
                  >
                    목록 비우기
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {queue.map((item) => (
                  <div
                    key={item.uid}
                    className="rounded-xl border border-border-subtle bg-surface p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2">
                        {item.status === 'processing' && (
                          <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-brand-700" />
                        )}
                        {item.status === 'success' && (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gap-ok" />
                        )}
                        {(item.status === 'error' || item.status === 'need_password') && (
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-gap-short" />
                        )}
                        {(item.status === 'pending' || item.status === 'skipped') && (
                          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-stone-400" />
                        )}

                        <div className="min-w-0">
                          <p className="truncate font-bold text-stone-900">
                            {item.file.name}{' '}
                            <span className="font-normal text-stone-400">
                              ({(item.file.size / 1024 / 1024).toFixed(2)} MB)
                            </span>
                          </p>
                          <p
                            className={`mt-0.5 leading-relaxed ${
                              item.status === 'success'
                                ? 'text-gap-ok'
                                : item.status === 'error' || item.status === 'need_password'
                                  ? 'text-gap-short'
                                  : 'text-stone-500'
                            }`}
                          >
                            {item.message}
                          </p>
                        </div>
                      </div>

                      {!isRunning && item.status !== 'processing' && (
                        <button
                          type="button"
                          onClick={() => removeItem(item.uid)}
                          className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-gap-short"
                          title="목록에서 제거"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* 개별 PDF 암호가 공통 암호와 다르거나 미입력인 경우 개별 입력칸 노출 */}
                    {item.status === 'need_password' && (
                      <div className="mt-2 flex items-center gap-2 pl-6">
                        <input
                          type="password"
                          value={item.password}
                          onChange={(e) =>
                            updateItem(item.uid, { password: e.target.value })
                          }
                          placeholder="이 파일 전용 비밀번호 입력 (예: 생년월일 6자리)"
                          className="w-full rounded-lg border border-brand-600 bg-brand-50/40 px-2.5 py-1.5 text-xs focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 푸터 액션 버튼 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle px-5 py-3.5">
          <button
            type="button"
            onClick={onOpenSettings}
            disabled={isRunning}
            className="text-xs font-medium text-stone-500 underline hover:text-brand-700 disabled:opacity-40"
          >
            모델 변경 / API 설정
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isRunning}
              className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-40"
            >
              {successCount > 0 && pendingCount === 0 && retryableCount === 0
                ? '분석 결과 보기'
                : '닫기'}
            </button>

            {retryableCount > 0 && (
              <button
                type="button"
                onClick={() => void runBatchAnalyze(['need_password', 'error'])}
                disabled={isRunning || !hasApiKey}
                className="flex items-center gap-1.5 rounded-lg bg-gold-600 px-4 py-2 text-xs font-semibold text-white hover:bg-gold-500 disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>실패·암호 파일 재시도 ({retryableCount})</span>
              </button>
            )}

            {pendingCount > 0 && (
              <button
                type="button"
                onClick={() => void runBatchAnalyze(['pending'])}
                disabled={isRunning || !hasApiKey}
                className="flex items-center gap-1.5 rounded-lg bg-brand-900 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
              >
                {isRunning && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>일괄 AI 분석 시작 ({pendingCount}건)</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}