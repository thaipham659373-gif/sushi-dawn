'use client';

import { useManager } from '@/controllers/manager/ManagerProvider';
import { useManagerCommand } from '@/controllers/manager/use-manager-command';
import { errorText } from '@/models/api';
import {
  childAmount,
  classify,
  type Detail,
  fromLocalInput,
  newVersionCode,
  RATE_KEYS,
  rateOf,
  ratesBody,
  toLocalInput,
} from '@/models/manager/policy-data';
import * as PolicyModel from '@/models/policy.model';
import type { Policy, PolicyDetail } from '@/models/types/manager';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';

export type Promo = { key: string; name: string; start: string; end: string };

export type Form = {
  name: string;
  adult: Record<string, string>;
  childUnderAge: string;
  discount: string;
  promos: Promo[];
};

export const rateKey = (kind: string, minutes: number) => `${kind}:${minutes}`;

export function formFrom(p: Detail): Form {
  return {
    name: p.name,
    adult: Object.fromEntries(
      RATE_KEYS.map((k) => [rateKey(k.kind, k.minutes), rateOf(p.rates, k.kind, k.minutes, 'adult') ?? '']),
    ),
    childUnderAge: String(p.childUnderAge),
    discount: String(100 - p.childPayPercent),
    promos: p.promotions.map((x) => ({
      key: x.id,
      name: x.name,
      start: toLocalInput(x.startsAt),
      end: toLocalInput(x.endsAt),
    })),
  };
}

/** Controller của PolicyEditor: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function usePolicyEditor({ policyId }: { policyId: string }) {
  const router = useRouter();
  const { handleAuthError, notify } = useManager();
  const { run, busy } = useManagerCommand();
  const [detail, setDetail] = useState<PolicyDetail | null>(null);
  const [list, setList] = useState<Policy[]>([]);
  const [current, setCurrent] = useState<Detail | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [laterAt, setLaterAt] = useState('');
  const load = useCallback(async () => {
    const [d, l] = await Promise.all([PolicyModel.policyDetail(policyId), PolicyModel.policies()]);
    setDetail(d);
    setList(l.items);
    const { currentId } = classify(l.items);
    setCurrent(
      currentId && currentId !== d.policy.id
        ? (await PolicyModel.policyDetail(currentId)).policy
        : currentId === d.policy.id
          ? d.policy
          : null,
    );
    return d;
  }, [policyId]);
  useEffect(() => {
    let cancelled = false;
    load()
      .then((d) => !cancelled && setForm(formFrom(d.policy)))
      .catch((e) => {
        if (!cancelled && !handleAuthError(e)) setLoadError(errorText(e));
      });
    return () => {
      cancelled = true;
    };
  }, [load, handleAuthError]);
  const policy = detail?.policy;
  const isDraft = policy?.status === 'draft';
  const st = policy ? classify(list).state(policy) : null;
  const check = useMemo(() => {
    if (!form) return null;
    const errors: string[] = [];
    const field: Record<string, string> = {};
    const age = Number(form.childUnderAge);
    const discount = Number(form.discount);
    if (!form.name.trim()) field.name = 'Nhập tên phiên bản.';
    if (form.childUnderAge === '' || !Number.isInteger(age) || age < 0 || age > 17)
      field.age = 'Tuổi trẻ em từ 0 đến 17.';
    if (form.discount === '' || !Number.isInteger(discount) || discount < 0 || discount > 100)
      field.discount = 'Mức giảm từ 0 đến 100%.';
    const pay = 100 - (Number.isInteger(discount) ? discount : 0);
    const rates: { kind: string; minutes: number; age: string; amount: string }[] = [];
    const childPreview: Record<string, string | null> = {};
    for (const k of RATE_KEYS) {
      const key = rateKey(k.kind, k.minutes);
      const adult = form.adult[key] ?? '';
      if (!adult || BigInt(adult) <= 0n) {
        field[key] = 'Nhập giá lớn hơn 0.';
        childPreview[key] = null;
        continue;
      }
      const child = field.discount ? null : childAmount(adult, pay);
      childPreview[key] = child;
      if (!field.discount && child === null)
        field[key] = `Giá × ${pay}% không ra số đồng tròn. Dùng giá chia hết cho 100.`;
      rates.push({ kind: k.kind, minutes: k.minutes, age: 'adult', amount: adult });
      if (child !== null) rates.push({ kind: k.kind, minutes: k.minutes, age: 'child', amount: child });
    }
    const promotions = form.promos.map((p, i) => {
      const startsAt = fromLocalInput(p.start);
      const endsAt = fromLocalInput(p.end);
      if (!p.name.trim()) field['promo-name-' + i] = 'Nhập tên đợt.';
      if (!startsAt || !endsAt) field['promo-time-' + i] = 'Chọn đủ thời gian bắt đầu và kết thúc.';
      else if (Date.parse(endsAt) <= Date.parse(startsAt))
        field['promo-time-' + i] = 'Kết thúc phải sau bắt đầu.';
      return { name: p.name.trim(), startsAt, endsAt };
    });
    for (const v of Object.values(field)) if (!errors.includes(v)) errors.push(v);
    return {
      field,
      errors,
      childPreview,
      body: { name: form.name.trim(), childUnderAge: age, childPayPercent: pay, rates, promotions },
    };
  }, [form]);
  const savedBody = useMemo(
    () =>
      policy
        ? JSON.stringify({
            name: policy.name,
            childUnderAge: policy.childUnderAge,
            childPayPercent: policy.childPayPercent,
            rates: ratesBody(policy.rates)
              .slice()
              .sort((a, b) => `${a.kind}${a.minutes}${a.age}`.localeCompare(`${b.kind}${b.minutes}${b.age}`)),
            promotions: policy.promotions.map((p) => ({
              name: p.name,
              startsAt: new Date(p.startsAt).toISOString(),
              endsAt: new Date(p.endsAt).toISOString(),
            })),
          })
        : '',
    [policy],
  );
  const formBody = check
    ? JSON.stringify({
        ...check.body,
        rates: check.body.rates
          .slice()
          .sort((a, b) => `${a.kind}${a.minutes}${a.age}`.localeCompare(`${b.kind}${b.minutes}${b.age}`)),
      })
    : '';
  const dirty = isDraft && formBody !== savedBody;
  const set = (patch: Partial<Form>) => {
    setForm((f) => (f ? { ...f, ...patch } : f));
    setError('');
    setReviewing(false);
  };
  /** QL23: lưu trọn cấu hình nháp. Trả true nếu đã lưu (hoặc không có gì để lưu). */
  const save = async (): Promise<boolean> => {
    setTried(true);
    setError('');
    if (!check || !detail || check.errors.length) return false;
    if (!dirty) return true;
    const result = await run('save', PolicyModel.updatePolicy(policyId, check.body), {
      'If-Match': detail.etag,
    });
    if (result.error !== undefined) {
      if (result.status === 412 || result.status === 428) {
        const fresh = await load().catch(() => null);
        if (fresh) setForm(formFrom(fresh.policy));
        setError('Bản nháp vừa được sửa ở nơi khác. Đã tải lại bản mới nhất, kiểm tra rồi lưu lại.');
      } else setError(result.error);
      return false;
    }
    const fresh = await load().catch(() => null);
    if (fresh) setForm(formFrom(fresh.policy));
    notify('Đã lưu bản nháp.');
    return true;
  };
  const openReview = async () => {
    if (await save()) {
      setReviewing(true);
      setWhen('now');
      setLaterAt('');
      window.setTimeout(() => document.getElementById('xem-lai')?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  };
  const laterIso = fromLocalInput(laterAt);
  const laterProblem =
    when === 'later'
      ? !laterIso
        ? 'Chọn ngày giờ bắt đầu áp dụng.'
        : Date.parse(laterIso) <= Date.now()
          ? 'Thời điểm hẹn phải sau bây giờ.'
          : ''
      : '';
  const publish = async () => {
    if (!detail || laterProblem || busy) return;
    const effectiveAt = when === 'now' ? new Date().toISOString() : laterIso;
    const result = await run('publish', PolicyModel.publishPolicy(policyId, { effectiveAt }), {
      'If-Match': detail.etag,
    });
    if (result.error !== undefined) {
      if (result.status === 412 || result.status === 428) {
        await load().catch(() => null);
        setReviewing(false);
        return setError('Bản nháp vừa được sửa ở nơi khác. Đã tải lại, kiểm tra rồi công bố lại.');
      }
      return setError(result.error);
    }
    router.push('/quan-ly/chinh-sach?cong-bo=' + policyId);
  };
  const copyToDraft = async () => {
    if (!policy) return;
    const result = await run<Policy>(
      'copy',
      PolicyModel.createPolicy({
        versionCode: newVersionCode(),
        name: `${policy.name} (bản sao)`,
        effectiveAt: new Date().toISOString(),
        childUnderAge: policy.childUnderAge,
        childPayPercent: policy.childPayPercent,
        rates: ratesBody(policy.rates),
        promotions: policy.promotions.map((p) => ({
          name: p.name,
          startsAt: p.startsAt,
          endsAt: p.endsAt,
        })),
      }),
    );
    if (result.error !== undefined) return notify(result.error, 'error');
    router.push(`/quan-ly/chinh-sach/${result.data.id}`);
  };
  return {
    busy,
    current,
    form,
    tried,
    error,
    loadError,
    reviewing,
    setReviewing,
    when,
    setWhen,
    laterAt,
    setLaterAt,
    policy,
    isDraft,
    st,
    check,
    dirty,
    set,
    save,
    openReview,
    laterProblem,
    publish,
    copyToDraft,
  };
}
