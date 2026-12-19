// =============================================================================
// CONTROLLER · Trang công khai (chưa đăng nhập): thông tin quán, kiểm tra QR bàn, ảnh món.
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import type { Request, Response } from 'express';
import type { Databases } from '../models/db.js';
import * as MenuModel from '../models/menu.model.js';
import * as PolicyModel from '../models/policy.model.js';
import type { UIContext } from '../models/shared/context.js';
import * as TableModel from '../models/table.model.js';
import { uid } from '../validators/ui.js';
import { renderFile } from '../views/file.view.js';

/** CC02 · Kiểm tra mã QR bàn: bàn đang mở hay chưa. */
export const tableEntry = (x: UIContext) => TableModel.checkEntry(x);

/** CC01 · Thông tin quán và giá gói công khai. */
export const restaurant = (x: UIContext) => PolicyModel.publicInfo(x);

/** Ảnh món công khai (thực đơn khách). Link có ?v=<phiên bản> thì cho trình duyệt lưu đệm 1 năm. */
export async function menuImage(db: Databases, req: Request, res: Response) {
  const image = await MenuModel.dishImage(db, uid.parse(req.params.dishId));
  renderFile(res, 'image/webp', image.bytes, {
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cache-Control':
      req.query.v === image.version ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
}
