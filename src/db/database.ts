import Dexie, { type Table } from 'dexie';
import { APP_VERSION } from '../constants/appInfo';
import type { Profile, Policy, CoverageItem, AppBackupData } from '../types/insurance';

export class InsuranceDatabase extends Dexie {
  profiles!: Table<Profile, number>;
  policies!: Table<Policy, number>;
  coverages!: Table<CoverageItem, number>;

  constructor() {
    super('InsuranceAnalyzerDB');

    this.version(1).stores({
      profiles: '++id, name, relationship, createdAt',
      policies: '++id, profileId, insurer, policyNumber, paymentEndDate, status',
      coverages: '++id, policyId, profileId, category, [profileId+category]'
    });
  }
}

export const db = new InsuranceDatabase();

/** 증권 삭제 시 하위 특약 일괄 연쇄 삭제 (Cascade Delete) */
export async function deletePolicyWithCoverages(policyId: number): Promise<void> {
  await db.transaction('rw', db.policies, db.coverages, async () => {
    await db.coverages.where('policyId').equals(policyId).delete();
    await db.policies.delete(policyId);
  });
}

/** 프로필 삭제 시 해당 프로필의 모든 증권·특약 일괄 삭제 */
export async function deleteProfileCascade(profileId: number): Promise<void> {
  await db.transaction('rw', db.profiles, db.policies, db.coverages, async () => {
    await db.coverages.where('profileId').equals(profileId).delete();
    await db.policies.where('profileId').equals(profileId).delete();
    await db.profiles.delete(profileId);
  });
}

/** 전체 데이터 JSON 백업 객체 생성 */
export async function exportAllData(): Promise<AppBackupData> {
  const [profiles, policies, coverages] = await Promise.all([
    db.profiles.toArray(),
    db.policies.toArray(),
    db.coverages.toArray()
  ]);

  return {
    appVersion: APP_VERSION,
    version: 1,
    exportedAt: new Date().toISOString(),
    profiles,
    policies,
    coverages
  };
}

/** JSON 백업 복원 (기존 데이터 초기화 후 ID 보존 복원) */
export async function importAllData(backup: AppBackupData): Promise<void> {
  if (!backup || !Array.isArray(backup.profiles) || !Array.isArray(backup.policies)) {
    throw new Error('유효하지 않은 백업 파일 형식입니다.');
  }

  await db.transaction('rw', db.profiles, db.policies, db.coverages, async () => {
    await db.coverages.clear();
    await db.policies.clear();
    await db.profiles.clear();

    if (backup.profiles.length > 0) await db.profiles.bulkAdd(backup.profiles);
    if (backup.policies.length > 0) await db.policies.bulkAdd(backup.policies);
    if (backup.coverages?.length > 0) await db.coverages.bulkAdd(backup.coverages);
  });
}