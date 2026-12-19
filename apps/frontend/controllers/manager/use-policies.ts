'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { useManagerCommand } from '@/controllers/manager/use-manager-command';
import { errorText } from '@/models/api';
import { classify, dateTime, type Detail, newVersionCode, ratesBody } from '@/models/manager/policy-data';
import * as PolicyModel from '@/models/policy.model';
import type { Policy } from '@/models/types/manager';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';

/** Giá đã chốt với quán, dùng khi chưa có phiên bản nào để sao chép. */
export const DEFAULT_RATES = [
  { kind: 'package', minutes: 60, age: 'adult', amount: '179000' },
  { kind: 'package', minutes: 60, age: 'child', amount: '125300' },
  { kind: 'package', minutes: 90, age: 'adult', amount: '239000' },
  { kind: 'package', minutes: 90, age: 'child', amount: '167300' },
  { kind: 'extension', minutes: 30, age: 'adult', amount: '60000' },
  { kind: 'extension', minutes: 30, age: 'child', amount: '42000' },
  { kind: 'extension', minutes: 60, age: 'adult', amount: '120000' },
  { kind: 'extension', minutes: 60, age: 'child', amount: '84000' },
];

export const today = () => dateTime(new Date().toISOString()).slice(0, 10);

/** Controller của PoliciesScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function usePolicies({ publishedId }: { publishedId: string | null }) {
  const router = useRouter();
  const { handleAuthError, notify } = useManager();
  const { run, busy } = useManagerCommand();
  const [policies, setPolicies] = useState<Policy[] | null>(null);
  const [current, setCurrent] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [justPublished, setJustPublished] = useState(publishedId);
  const load = useCallback(async () => {
    try {
      const list = await PolicyModel.policies();
      setPolicies(list.items);
      const { currentId } = classify(list.items);
      setCurrent(currentId ? (await PolicyModel.policyDetail(currentId)).policy : null);
      setError('');
    } catch (e) {
      if (!handleAuthError(e)) setError(errorText(e));
    }
  }, [handleAuthError]);
  useEffect(() => {
    void load();
  }, [load]);
  const { state } = useMemo(() => classify(policies ?? []), [policies]);
  const sorted = useMemo(
    () =>
      [...(policies ?? [])].sort((a, b) => {
        const rank = (p: Policy) => ({ draft: 0, scheduled: 1, current: 2, past: 3 })[state(p)];
        return rank(a) - rank(b) || Date.parse(b.effectiveAt) - Date.parse(a.effectiveAt);
      }),
    [policies, state],
  );
  const drafts = sorted.filter((p) => p.status === 'draft');
  const scheduled = sorted.filter((p) => state(p) === 'scheduled');
  const published = justPublished ? policies?.find((p) => p.id === justPublished) : undefined;
  const createDraft = async () => {
    const body = {
      versionCode: newVersionCode(),
      name: `Bảng giá ${today()}`,
      effectiveAt: new Date().toISOString(),
      childUnderAge: current?.childUnderAge ?? 12,
      childPayPercent: current?.childPayPercent ?? 70,
      rates: current ? ratesBody(current.rates) : DEFAULT_RATES,
      promotions: (current?.promotions ?? []).map((p) => ({
        name: p.name,
        startsAt: p.startsAt,
        endsAt: p.endsAt,
      })),
    };
    const result = await run<Policy>('create', PolicyModel.createPolicy(body));
    if (result.error !== undefined) return notify(result.error, 'error');
    router.push(`/quan-ly/chinh-sach/${result.data.id}`);
  };
  return {
    router,
    busy,
    policies,
    current,
    error,
    setJustPublished,
    state,
    sorted,
    drafts,
    scheduled,
    published,
    createDraft,
  };
}
