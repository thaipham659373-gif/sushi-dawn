// =============================================================================
// CONTROLLER · Tài liệu API dạng OpenAPI (JSON) cho lập trình viên / công cụ thử API
// -----------------------------------------------------------------------------
//   GET /api/v1/openapi.json     API cũ (sinh từ config/legacy-catalog.ts + validators)
//   GET /api/v1/ui-openapi.json  API giao diện (sinh từ config/ui-catalog.json)
// =============================================================================
import type { Request, Response } from 'express';
import { openapi } from '../utils/openapi.js';
import { uiOpenapi } from '../utils/ui-openapi.js';
import { renderJson } from '../views/json.view.js';

export const legacyDocs = (_req: Request, res: Response) => renderJson(res, 200, openapi());
export const uiDocs = (_req: Request, res: Response) => renderJson(res, 200, uiOpenapi());
