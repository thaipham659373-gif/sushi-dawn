// =============================================================================
// CONTROLLER · App quản lý · Thực đơn: nhóm món, món, ảnh món.
// Mỗi hàm nhận "ngữ cảnh" đã qua middleware (đăng nhập, CSRF, dữ liệu hợp lệ), gọi Model
// rồi trả dữ liệu; ui.controller.ts (respond) đưa kết quả cho View (views/json.view.ts) trình bày.
// =============================================================================
import type { Request, Response } from 'express';
import * as MenuModel from '../../models/menu.model.js';
import type { UIContext } from '../../models/shared/context.js';
import { check } from '../../utils/errors.js';

/** QL14 · Tìm / lọc món. */
export const dishes = (x: UIContext) => MenuModel.dishesForManager(x);

/** QL11 · Nhóm món. */
export const groups = (x: UIContext) => MenuModel.groupsForManager(x);

/** QL12 · Thêm nhóm món. */
export const createGroup = (x: UIContext) => MenuModel.createGroupFromManager(x);

/** QL13 · Sửa / lưu trữ / khôi phục nhóm. */
export const updateGroup = (x: UIContext) => MenuModel.editGroup(x);

/** QL15 · Thêm món. */
export const createDish = (x: UIContext) => MenuModel.createDishFromManager(x);

/** QL16 · Đọc một món để sửa. */
export const dish = (x: UIContext) => MenuModel.dishDetail(x);

/** QL17 · Sửa / lưu trữ / khôi phục món. */
export const updateDish = (x: UIContext) => MenuModel.editDish(x);

/** QL18 · Thêm hoặc thay ảnh món (ảnh được thu về WebP 400x400). */
export async function setImage(x: UIContext, _req: Request, res: Response) {
  const file = res.locals.file as Express.Multer.File | undefined;
  check(file, 'Cần file ảnh', 422);
  return MenuModel.setDishImage(x, 'QL18', file.buffer);
}

/** QL19 · Gỡ ảnh món (giữ món và nội dung). */
export const removeImage = (x: UIContext, _req: Request, res: Response) =>
  MenuModel.setDishImage(x, 'QL19', (res.locals.file as Express.Multer.File | undefined)?.buffer);
