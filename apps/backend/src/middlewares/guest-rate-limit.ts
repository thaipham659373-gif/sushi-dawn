import type { Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Actor } from '../services/context.js';
import { ApiError } from '../utils/errors.js';

export type GuestWriteLimit = (req: Request, res: Response, actor: Actor) => Promise<void>;

export function guestWriteLimit(): GuestWriteLimit {
  const windowMs = 60_000;
  const scopedLimit = (scope: 'guestDevice' | 'guestVisit', limit: number) =>
    rateLimit({
      windowMs,
      limit,
      keyGenerator: (_req, res) => String(res.locals[scope]),
      legacyHeaders: false,
      handler: (_req, res, next) => {
        res.setHeader('Retry-After', String(windowMs / 1000));
        next(new ApiError(429, 'GUEST_RATE_LIMIT', 'Thao tác quá nhanh. Vui lòng thử lại sau.'));
      },
    });
  const device = scopedLimit('guestDevice', 8);
  const visit = scopedLimit('guestVisit', 40);
  return async (req, res, actor) => {
    res.locals.guestDevice = actor.id;
    res.locals.guestVisit = actor.visitId;
    for (const limit of [device, visit])
      await new Promise<void>(
        (resolve, reject) => void limit(req, res, (err) => (err ? reject(err) : resolve())),
      );
  };
}
