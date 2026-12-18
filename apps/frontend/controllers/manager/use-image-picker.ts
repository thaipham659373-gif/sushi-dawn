'use client';

import { IMAGE_MAX, IMAGE_TYPES } from '@/models/manager/menu-data';
import { useEffect, useRef, useState } from 'react';

export type Props =
  | { mode: 'create'; name: string; onPick: (file: File | null) => void }
  | {
      mode: 'edit';
      name: string;
      currentUrl: string | null;
      busy: boolean;
      onUpload: (file: File) => Promise<string | null>;
      onRemove: () => Promise<string | null>;
    };

/** Controller của ImagePicker: trạng thái, tải dữ liệu, xử lý sự kiện. */
export function useImagePicker(props: Props) {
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
  return {
    input,
    file,
    preview,
    error,
    setError,
    confirmRemove,
    setConfirmRemove,
    choose,
    clear,
    current,
    shown,
    busy,
  };
}
