// =============================================================================
// MIDDLEWARE · Nhận dữ liệu multipart (ảnh món, ảnh chứng từ chuyển khoản)
// -----------------------------------------------------------------------------
// - file         : ảnh món (QL18), tối đa 1 tệp
// - proofImages  : ảnh chứng từ (NV36...), tối đa 5 tệp; đổi sang WebP, gắn vào body.evidence
// - metadata     : phần JSON đi kèm (FormData không gửi được JSON lồng)
// =============================================================================
import type express from 'express';
import multer from 'multer';
import { toWebp } from '../utils/image.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 5, fields: 20, fieldSize: 100000 },
}).fields([
  { name: 'file', maxCount: 1 },
  { name: 'proofImages', maxCount: 5 },
]);

export async function multipart(req: express.Request, res: express.Response) {
  await new Promise<void>((resolve, reject) =>
    upload(req, res, (e) => (e ? reject(e) : resolve())),
  );
  let b = req.body?.metadata ? JSON.parse(req.body.metadata) : (req.body ?? {});
  for (const key of [
    'expectedCheckoutRevision',
    'expectedCorrectionNo',
    'cashChangeAfterVnd',
    'bankFundsVerified',
  ])
    if (
      typeof b[key] === 'string' &&
      ['expectedCheckoutRevision', 'expectedCorrectionNo', 'bankFundsVerified'].includes(key)
    )
      b[key] = JSON.parse(b[key]);
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  const proofs = files?.proofImages ?? [];
  const images = [];
  for (const file of proofs)
    images.push({
      mediaType: 'image/webp',
      base64: (await toWebp(file.buffer)).toString('base64'),
    });
  if (images.length) {
    b.evidence = images[0];
    b.evidenceList = images.slice(1);
  }
  return { body: b, file: files?.file?.[0] };
}
