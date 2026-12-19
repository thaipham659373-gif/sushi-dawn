// =============================================================================
// ROUTES · API cũ (Bearer token): đường dẫn trong config/legacy-catalog.ts -> legacy.controller
// -----------------------------------------------------------------------------
// Một yêu cầu đi qua:  legacy-request (middleware) -> LegacyController -> Model -> View
// =============================================================================
import express from 'express';
import { endpoints } from '../config/legacy-catalog.js';
import * as LegacyController from '../controllers/legacy.controller.js';
import type { GuestWriteLimit } from '../middlewares/guest-rate-limit.js';
import { legacyRequest } from '../middlewares/legacy-request.js';
import type { Databases } from '../models/db.js';

export function legacyRoutes(db: Databases, checkGuestWrite: GuestWriteLimit) {
  const router = express.Router();
  for (const e of endpoints)
    router[e.method](e.path, legacyRequest(db, e, checkGuestWrite), LegacyController.handler(e));
  return router;
}
