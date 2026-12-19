// ============================================================================
// views/shared/bill-format.ts — HIỂN THỊ DÒNG BILL CHO NHÂN VIÊN VÀ QUẢN LÝ
// ----------------------------------------------------------------------------
// Backend gửi dòng bill dạng kỹ thuật: { itemKind: 'package', description: 'Vé 1 (adult)', amountVnd: '300000' }
// File này đổi thành chữ dễ đọc và gộp các dòng giống nhau: "Vé người lớn × 3 · 900.000đ".
// Dùng ở: bill nhân viên (BillScreen, PaperPreviewBox), chi tiết bill quản lý (InvoiceDetailScreen),
//         Tiền vào/ra (CashFlowScreen). Web khách có cách gộp riêng trong hoa-don/BillScreen.tsx.
// ============================================================================

// Hiển thị bill dùng chung cho nhân viên và quản lý.

/** Tên phương thức thanh toán / hoàn tiền. */
// Ví dụ: METHOD_LABEL['cash'] → 'Tiền mặt'
export const METHOD_LABEL: Record<string, string> = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản' };

// Dạng một dòng bill (chỉ những trường file này cần)
//   itemKind   : loại dòng — package (vé), upgrade (nâng gói), extension (gia hạn), holiday_discount (ưu đãi lễ)
//   description: mô tả backend gửi, ví dụ 'Vé 1 (adult)'
//   amountVnd  : tiền của cả dòng, dạng chữ, ví dụ '300000'
//   quantity   : số lượng (không có thì tính là 1)
type Line = { itemKind: string; description: string; amountVnd: string; quantity?: number };

/** Đổi dòng bill kỹ thuật ("Vé 1 (adult)") thành chữ dễ đọc ("Vé người lớn"). */
export function lineLabel(item: Line) {
  // dòng vé: xem mô tả có "(child)" hay "(adult)"
  if (item.itemKind === 'package') {
    if (/\(child\)/.test(item.description)) return 'Vé trẻ em';
    if (/\(adult\)/.test(item.description)) return 'Vé người lớn';
    return 'Vé buffet';
  }
  if (item.itemKind === 'upgrade') return 'Nâng gói 60 → 90 phút';
  if (item.itemKind === 'extension') return 'Gia hạn giờ gọi món';
  if (item.itemKind === 'holiday_discount') return 'Ưu đãi ngày lễ (miễn 1 vé)';
  // loại khác → giữ nguyên mô tả backend gửi
  return item.description;
}

/** Gộp dòng bill để đọc nhanh: "Vé người lớn × 3 · 900.000đ". Tiền dòng là tổng dòng, không nhân lại. */
// Ví dụ vào: 3 dòng 'Vé 1 (adult)' 300000 → ra: [{ label: 'Vé người lớn', count: 3, total: 900000 }]
export function groupLines(items: Line[] = []) {
  // bảng gom theo nhãn: nhãn → { nhãn, số lượng, tổng tiền }
  const groups = new Map<string, { label: string; count: number; total: number }>();
  for (const item of items) {
    // đổi dòng thành nhãn dễ đọc
    const label = lineLabel(item);
    // lấy nhóm đã có của nhãn này, chưa có thì tạo nhóm mới bắt đầu từ 0
    const g = groups.get(label) ?? { label, count: 0, total: 0 };
    // cộng số lượng (không ghi thì là 1)
    g.count += item.quantity ?? 1;
    // cộng tiền (đổi chữ '300000' thành số)
    g.total += Number(item.amountVnd);
    groups.set(label, g);
  }
  // trả về danh sách các nhóm theo thứ tự xuất hiện
  return [...groups.values()];
}
