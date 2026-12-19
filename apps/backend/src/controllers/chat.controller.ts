// =============================================================================
// CONTROLLER · Chat giữa bàn và quầy (KH14, KH15 phía khách; NV47, NV48 phía nhân viên)
// =============================================================================
import * as ChatModel from '../models/chat.model.js';
import type { UIContext } from '../models/shared/context.js';

/** KH14 / NV47 · Đọc tin nhắn của lượt. */
export const messages = (x: UIContext) => ChatModel.visitChat(x, false);
/** KH15 / NV48 · Gửi tin nhắn. */
export const send = (x: UIContext) => ChatModel.visitChat(x, true);
