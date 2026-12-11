import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Activity,
  FileJson,
  Home,
  Trash2,
  Unlink,
  UserPlus,
  X
} from 'lucide-react';
import { db, deleteProfileCascade } from '../db/database';
import type { Gender, LinkedHealthCheckup, Profile } from '../types/insurance';
import { DEFAULT_HOUSEHOLD_NAME } from '../utils/analyzer';
import { parseHealthCheckupJson } from '../utils/healthCheckupLinker';

interface ProfileModalProps {
  existingProfile?: Profile | null;
  existingHouseholds: string[];
  onClose: () => void;
  onSaved: (savedProfileId: number) => void;
  onDeleted?: () => void;
}

export function ProfileModal({
  existingProfile,
  existingHouseholds,
  onClose,
  onSaved,
  onDeleted
}: ProfileModalProps) {
  const isEdit = Boolean(existingProfile?.id);
  const healthFileRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState<string>(existingProfile?.name ?? '');
  const [relationship, setRelationship] = useState<Profile['relationship']>(
    existingProfile?.relationship ?? 'self'
  );
  const [householdName, setHouseholdName] = useState<string>(
    existingProfile?.householdName ?? DEFAULT_HOUSEHOLD_NAME
  );
  const [birthYear, setBirthYear] = useState<string>(
    String(existingProfile?.birthYear ?? 1984)
  );
  const [gender, setGender] = useState<Gender>(existingProfile?.gender ?? 'M');
  const [monthlyIncomeMan, setMonthlyIncomeMan] = useState<string>(
    existingProfile?.monthlyIncome
      ? String(Math.round(existingProfile.monthlyIncome / 10_000))
      : ''
  );
  const [isDriver, setIsDriver] = useState<boolean>(existingProfile?.isDriver ?? true);
  const [hasDependents, setHasDependents] = useState<boolean>(
    existingProfile?.hasDependents ?? false
  );
  const [healthLink, setHealthLink] = useState<LinkedHealthCheckup | undefined>(
    existingProfile?.healthLink
  );
  const [healthLinkMsg, setHealthLinkMsg] = useState<string>('');

  // 추천 세대 프리셋 (중복 제거)
  const householdPresets = Array.from(
    new Set([DEFAULT_HOUSEHOLD_NAME, '부모님 댁', '처가·시댁', ...existingHouseholds])
  );

  const handleHealthJsonUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setHealthLinkMsg('');
    try {
      const text = await file.text();
      const parsed = parseHealthCheckupJson(text, file.name);
      setHealthLink(parsed);
      setHealthLinkMsg(
        parsed.findings.length > 0
          ? `연동 완료: 주의 지표 ${parsed.findings.length}건이 감지되어 관련 권장 담보가 자동 상향됩니다.`
          : '연동 완료: 최근 검진 결과에서 특이 위험 수치가 발견되지 않았습니다.'
      );
    } catch (err: unknown) {
      setHealthLinkMsg(
        err instanceof Error ? err.message : '건강검진 JSON 분석 중 오류가 발생했습니다.'
      );
    } finally {
      if (healthFileRef.current) healthFileRef.current.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedHouse = householdName.trim() || DEFAULT_HOUSEHOLD_NAME;
    const parsedYear = Number(birthYear);
    if (!trimmedName || Number.isNaN(parsedYear) || parsedYear < 1920 || parsedYear > 2030) {
      alert('이름과 올바른 출생연도(예: 1984)를 입력해 주세요.');
      return;
    }

    const parsedIncome = monthlyIncomeMan.trim()
      ? Math.max(0, Math.round(Number(monthlyIncomeMan) || 0)) * 10_000
      : undefined;

    const nowIso = new Date().toISOString();

    if (isEdit && existingProfile?.id) {
      await db.profiles.update(existingProfile.id, {
        name: trimmedName,
        relationship,
        householdName: trimmedHouse,
        birthYear: parsedYear,
        gender,
        monthlyIncome: parsedIncome,
        isDriver,
        hasDependents,
        healthLink,
        updatedAt: nowIso
      });
      onSaved(existingProfile.id);
    } else {
      const newId = await db.profiles.add({
        name: trimmedName,
        relationship,
        householdName: trimmedHouse,
        birthYear: parsedYear,
        gender,
        monthlyIncome: parsedIncome,
        isDriver,
        hasDependents,
        healthLink,
        createdAt: nowIso,
        updatedAt: nowIso
      });
      onSaved(newId);
    }
  };

  const handleDelete = async () => {
    if (!existingProfile?.id) return;
    const ok = window.confirm(
      `[${existingProfile.name}] 프로필과 등록된 모든 보험 증권·특약 데이터가 영구 삭제됩니다. 계속할까요?`
    );
    if (!ok) return;
    await deleteProfileCascade(existingProfile.id);
    onDeleted?.();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-border-subtle bg-surface shadow-xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-brand-700" />
            <h2 className="text-base font-bold text-stone-900">
              {isEdit ? '프로필 정보 수정' : '새 가족 프로필 추가'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-4 overflow-y-auto p-5 text-sm"
        >
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">이름 (별칭) *</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: 본인, 배우자, 아버지"
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-stone-700">가족 관계</span>
              <select
                value={relationship}
                onChange={(e) =>
                  setRelationship(e.target.value as Profile['relationship'])
                }
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
              >
                <option value="self">본인</option>
                <option value="spouse">배우자</option>
                <option value="parent">부모님</option>
                <option value="child">자녀</option>
                <option value="other">기타 가족</option>
              </select>
            </label>
          </div>

          {/* 거주 세대(가구 그룹명) 지정 */}
          <div className="rounded-xl border border-brand-100 bg-brand-50/40 p-3.5">
            <label className="flex items-center gap-1.5 text-xs font-bold text-brand-900">
              <Home className="h-3.5 w-3.5" />
              거주 세대 / 가구 그룹명 (가구 합산·일배책 중복 분리 기준)
            </label>
            <input
              type="text"
              value={householdName}
              onChange={(e) => setHouseholdName(e.target.value)}
              placeholder="예: 우리 집, 부모님 댁"
              className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs focus:border-brand-700 focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {householdPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setHouseholdName(preset)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                    householdName === preset
                      ? 'bg-brand-900 text-white'
                      : 'bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">출생연도 *</span>
              <input
                type="number"
                required
                min={1920}
                max={2030}
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
              />
            </label>

            <div>
              <span className="text-xs font-semibold text-stone-700">성별 *</span>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {(['M', 'F'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGender(g)}
                    className={`rounded-lg border py-2 text-xs font-semibold transition ${
                      gender === g
                        ? 'border-brand-900 bg-brand-900 text-white'
                        : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    {g === 'M' ? '남성' : '여성'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-semibold text-stone-700">
              월 세후 소득 (만 원, 선택 — 적정 보험료 5~10% 계산용)
            </span>
            <input
              type="number"
              min={0}
              value={monthlyIncomeMan}
              onChange={(e) => setMonthlyIncomeMan(e.target.value)}
              placeholder="예: 450 (미입력 시 비율 생략)"
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
            />
          </label>

          <div className="space-y-2 rounded-xl bg-canvas p-3.5 text-xs">
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={isDriver}
                onChange={(e) => setIsDriver(e.target.checked)}
                className="h-4 w-4 rounded accent-brand-700"
              />
              <span className="text-stone-800">
                <strong>자차 운전함</strong> (운전자 핵심 특약을 필수 권장 항목으로 포함)
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={hasDependents}
                onChange={(e) => setHasDependents(e.target.checked)}
                className="h-4 w-4 rounded accent-brand-700"
              />
              <span className="text-stone-800">
                <strong>경제적 부양가족 있음</strong> (정기/사망 보장 1억 원 권장 활성화)
              </span>
            </label>
          </div>

          {/* 4번 기능: 건강검진 앱(health-checkup-app) JSON 연동 */}
          <div className="space-y-2.5 rounded-xl border border-amber-200 bg-gold-100/40 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-stone-900">
                <Activity className="h-4 w-4 text-gold-600" />
                <span>건강검진 앱 JSON 연동 (맞춤 보장 자동 상향)</span>
              </div>
              {healthLink && (
                <button
                  type="button"
                  onClick={() => {
                    setHealthLink(undefined);
                    setHealthLinkMsg('건강검진 연동을 해제했습니다.');
                  }}
                  className="flex items-center gap-1 text-[11px] font-semibold text-gap-short hover:underline"
                >
                  <Unlink className="h-3 w-3" />
                  해제
                </button>
              )}
            </div>

            {healthLink ? (
              <div className="space-y-1.5 rounded-lg bg-white p-2.5">
                <p className="font-semibold text-stone-800">
                  연동 파일: {healthLink.sourceFileName}
                  {healthLink.latestCheckupDate
                    ? ` (최근 검진: ${healthLink.latestCheckupDate})`
                    : ''}
                </p>
                {healthLink.findings.length === 0 ? (
                  <p className="text-gap-ok">주의 지표 없음 (표준 권장 기준 유지)</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {healthLink.findings.map((f) => (
                      <span
                        key={f.tag}
                        className="rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-gap-short"
                        title={f.evidence}
                      >
                        {f.label} ({f.evidence})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-stone-600">
                건강검진 앱에서 백업한 <strong>JSON 파일</strong>을 불러오면 혈압·혈당·콜레스테롤·간·신장 수치를 분석해 관련 진단비 권장 기준을 자동 보정합니다.
              </p>
            )}

            <button
              type="button"
              onClick={() => healthFileRef.current?.click()}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-white py-2 text-xs font-bold text-stone-800 hover:bg-gold-100/60"
            >
              <FileJson className="h-4 w-4 text-gold-600" />
              <span>
                {healthLink ? '다른 건강검진 JSON으로 교체' : '건강검진 JSON 파일 불러오기'}
              </span>
            </button>
            <input
              ref={healthFileRef}
              type="file"
              accept="application/json"
              onChange={(e) => void handleHealthJsonUpload(e)}
              className="hidden"
            />
            {healthLinkMsg && (
              <p className="text-[11px] font-medium text-brand-700">{healthLinkMsg}</p>
            )}
          </div>

          <div className="flex items-center justify-between pt-2">
            {isEdit ? (
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-gap-short hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                프로필 삭제
              </button>
            ) : (
              <div />
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700"
              >
                취소
              </button>
              <button
                type="submit"
                className="rounded-lg bg-brand-900 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
              >
                {isEdit ? '수정 저장' : '프로필 생성'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}