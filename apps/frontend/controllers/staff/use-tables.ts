'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import * as PrintModel from '@/models/print.model';
import { needsAttention } from '@/views/staff/shared/table-status';
import type { StaffTable } from '@/models/types/staff';
import { useEffect, useState } from 'react';

export type Filter = 'all' | 'todo' | 'empty';

/** Controller của TablesScreen: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useTables() {
  const { tables, tablesLoaded, now, version } = useStaff();
  const [filter, setFilter] = useState<Filter>('all');
  const [unknownPrints, setUnknownPrints] = useState(0);
  const [allJobs, setAllJobs] = useState(false);
  useEffect(() => {
    let cancelled = false;
    PrintModel.uncertainPrintJobs()
      .then((page) => {
        if (!cancelled) setUnknownPrints(page.items.length);
      })
      .catch(() => {
        /* không chặn màn bàn vì lỗi hàng đợi in */
      });
    return () => {
      cancelled = true;
    };
  }, [version]);
  const sum = (pick: (t: StaffTable) => number) => tables.reduce((n, t) => n + pick(t), 0);
  const inUse = tables.filter((t) => t.state !== 'empty');
  const empty = tables.length - inUse.length;
  const pending = sum((t) => t.pendingOrders);
  const paying = tables.filter((t) => t.paymentRequests > 0);
  const todo = tables.filter(needsAttention);
  const shown =
    filter === 'todo' ? todo : filter === 'empty' ? tables.filter((t) => t.state === 'empty') : tables;
  const jobs = [
    ...tables.flatMap((t) => {
      const href = `/nhan-vien/ban/${encodeURIComponent(t.code)}`;
      const list = [];
      if (t.pendingOrders)
        list.push({
          key: `${t.id}-o`,
          title: `${t.code} · Đơn mới`,
          text: `${t.pendingOrders} đơn đang chờ kiểm tra với bếp`,
          href: `/nhan-vien/don?ban=${encodeURIComponent(t.code)}`,
          action: 'Xem đơn cần duyệt',
        });
      if (t.paymentRequests)
        list.push({
          key: `${t.id}-p`,
          title: `${t.code} · Yêu cầu thanh toán`,
          text: 'Xử lý hết đơn và món trước khi chốt bill.',
          href: `${href}/bill`,
          action: 'Mở bill',
        });
      if (t.remainingPortions)
        list.push({
          key: `${t.id}-s`,
          title: `${t.code} · Món cần giao`,
          text: `${t.remainingPortions} phần đã duyệt chưa giao`,
          href: '/nhan-vien/giao-mon',
          action: 'Giao món',
        });
      if (t.hasNewGuestMessage)
        list.push({
          key: `${t.id}-c`,
          title: `${t.code} · Tin nhắn mới`,
          text: 'Khách vừa nhắn cho quầy',
          href: `${href}#chat`,
          action: 'Trả lời khách',
        });
      return list;
    }),
    ...(unknownPrints
      ? [
          {
            key: 'print',
            title: 'Máy in · Cần kiểm tra',
            text: `${unknownPrints} phiếu chưa rõ kết quả in`,
            href: '/nhan-vien/hang-doi-in',
            action: 'Mở hàng đợi in',
          },
        ]
      : []),
  ];
  return {
    tables,
    tablesLoaded,
    now,
    filter,
    setFilter,
    unknownPrints,
    allJobs,
    setAllJobs,
    inUse,
    empty,
    pending,
    paying,
    todo,
    shown,
    jobs,
  };
}
