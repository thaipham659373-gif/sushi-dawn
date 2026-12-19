// Nhãn phiếu in và ô nhập tiền của màn Bill nhân viên. Gộp dòng bill, tên phương thức: views/shared/bill-format.ts.

export const DOC_LABEL: Record<string, string> = {
  kitchen_ticket: 'Phiếu bếp',
  payment_provisional: 'Phiếu tạm tính + QR',
  payment_topup: 'Phiếu thu bù + QR',
  payment_bill: 'Bill đã thanh toán',
  paid_receipt: 'Bill đã thanh toán',
};

/** Chuỗi chỉ gồm chữ số → số; ô trống là 0. */
export const digits = (value: string) => Number(value.replace(/\D/g, '') || 0);
