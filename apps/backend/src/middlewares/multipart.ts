/**
 * GHI CHÚ ĐỌC MÃ — src/middlewares/multipart.ts
 * Vai trò: Đọc yêu cầu có file ảnh và metadata.
 * Luồng: Multer nhận file trong giới hạn → đọc metadata → chuyển kiểu trường → xử lý ảnh chứng từ → trả body và file ảnh món.
 * Điểm đọc: multipart.
 */
import type express from 'express';
import multer from 'multer';
import { image } from '../services/image.js';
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
    images.push({ mediaType: 'image/webp', base64: (await image(file.buffer)).toString('base64') });
  if (images.length) {
    b.evidence = images[0];
    b.evidenceList = images.slice(1);
  }
  return { body: b, file: files?.file?.[0] };
}
