'use client';

import { useStaff } from '@/controllers/staff/StaffProvider';
import { useCommand } from '@/controllers/staff/use-command';
import { errorText } from '@/models/api';
import * as BillModel from '@/models/bill.model';
import type { PaperPreview } from '@/models/types/staff';
import { useState } from 'react';

/** Controller của PaperPreviewBox: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function usePaperPreviewBox({
  invoiceId,
  revision,
  documentType,
  canPrint,
  hasPayments,
}: {
  invoiceId: string;
  revision: number;
  documentType: 'provisional' | 'paid_receipt';
  canPrint: boolean;
  hasPayments: boolean;
}) {
  const { notify } = useStaff();
  const { run, busy } = useCommand();
  const [preview, setPreview] = useState<PaperPreview | null>(null);
  const [error, setError] = useState('');
  const show = async () => {
    try {
      setPreview(await BillModel.paperPreview(invoiceId, revision, documentType));
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  };
  const print = async () => {
    const type = hasPayments ? 'topup' : 'provisional';
    const ok = await run(
      'print',
      BillModel.printPaper(invoiceId, {
        documentType: type,
        expectedCheckoutRevision: revision,
      }),
    );
    if (ok) notify(type === 'topup' ? 'Đã tạo việc in phiếu thu bù.' : 'Đã tạo việc in phiếu tạm tính.');
  };
  return { busy, preview, error, show, print };
}
