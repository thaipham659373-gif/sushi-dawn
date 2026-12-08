'use client';

import { ImagePlus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import ui from '@/components/noi-bo/ui.module.css';
import { DishThumb } from './DishThumb';
import styles from './dish.module.css';
import { IMAGE_MAX, IMAGE_TYPES } from './menu-data';

// M15Upload · Ảnh món (không bắt buộc).
// - Món mới: chọn ảnh để xem trước, ảnh được tải lên ngay sau khi tạo món (`onPick`).
// - Món đã có: chọn ảnh → "Lưu ảnh này" (QL18); "Gỡ ảnh" (QL19) có xác nhận. Lỗi tải ảnh không làm
//   mất ảnh đang dùng hay nội dung món.

type Props =
  | { mode: 'create'; name: string; onPick: (file: File | null) => void }
  | {
      mode: 'edit';
      name: string;
      currentUrl: string | null;
      busy: boolean;
      onUpload: (file: File) => Promise<string | null>;
      onRemove: () => Promise<string | null>;
    };

export function ImagePicker(props: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const choose = (picked: File | undefined) => {
    setError('');
    setConfirmRemove(false);
    if (!picked) return;
    if (!IMAGE_TYPES.split(',').includes(picked.type)) return setError('Chỉ nhận ảnh JPG, PNG hoặc WebP.');
    if (picked.size > IMAGE_MAX) return setError('Ảnh lớn hơn 5 MB. Chọn ảnh nhỏ hơn hoặc giảm kích thước.');
    setFile(picked);
    if (props.mode === 'create') props.onPick(picked);
  };
  const clear = () => {
    setFile(null);
    setError('');
    if (input.current) input.current.value = '';
    if (props.mode === 'create') props.onPick(null);
  };

  const current = props.mode === 'edit' ? props.currentUrl : null;
  const shown = preview ?? current;
  const busy = props.mode === 'edit' && props.busy;

  return (
    <section className={ui.box}>
      <h2>Ảnh món</h2>
      <p className={ui.boxText}>Không bắt buộc. Món không có ảnh vẫn hiện và gọi được bình thường.</p>
      <div className={styles.imageBox}>
        <DishThumb key={shown ?? 'none'} src={shown} alt={props.name || 'Ảnh món'} size={200} />
        {preview ? <span className={styles.previewTag}>Ảnh mới · chưa lưu</span> : null}
      </div>
      <input
        ref={input}
        type="file"
        accept={IMAGE_TYPES}
        hidden
        onChange={(e) => choose(e.target.files?.[0])}
      />
      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}

      {props.mode === 'edit' && file ? (
        <div className={styles.imageButtons}>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={async () => {
              const failed = await props.onUpload(file);
              if (failed) setError(failed);
              else clear();
            }}
          >
            {busy ? 'Đang tải ảnh…' : 'Lưu ảnh này'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={clear} disabled={busy}>
            Bỏ chọn
          </button>
        </div>
      ) : confirmRemove && props.mode === 'edit' ? (
        <div className={styles.confirmDanger}>
          <p>Gỡ ảnh khỏi món? Món vẫn giữ nguyên nội dung và trạng thái Còn/Hết.</p>
          <div className={styles.imageButtons}>
            <button
              type="button"
              className={`btn ${styles.dangerBtn}`}
              disabled={busy}
              onClick={async () => {
                const failed = await props.onRemove();
                if (failed) setError(failed);
                setConfirmRemove(false);
              }}
            >
              {busy ? 'Đang gỡ…' : 'Xác nhận gỡ ảnh'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setConfirmRemove(false)}
              disabled={busy}
            >
              Hủy
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.imageButtons}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => input.current?.click()}
            disabled={busy}
          >
            <ImagePlus size={17} aria-hidden="true" />
            {shown ? 'Thay ảnh' : 'Chọn ảnh'}
          </button>
          {props.mode === 'create' && file ? (
            <button type="button" className="btn btn-ghost" onClick={clear}>
              Bỏ ảnh
            </button>
          ) : null}
          {props.mode === 'edit' && current ? (
            <button
              type="button"
              className={`btn btn-ghost ${styles.dangerGhost}`}
              onClick={() => setConfirmRemove(true)}
              disabled={busy}
            >
              <Trash2 size={17} aria-hidden="true" />
              Gỡ ảnh
            </button>
          ) : null}
        </div>
      )}
      <p className={styles.small}>JPG, PNG hoặc WebP, tối đa 5 MB. Ảnh được thu về 400×400 để tải nhanh.</p>
    </section>
  );
}
