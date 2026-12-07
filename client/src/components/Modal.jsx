/**
 * Модальні вікна: базове вікно та вікно підтвердження незворотних дій.
 * Закриваються клавішею Escape або кліком поза вікном.
 * @module components/Modal
 */
import { useEffect } from 'react';
import { ButtonSpinner } from './ui.jsx';

export function Modal({ open, title, onClose, children, footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    // Клік по затемненому фону (але не по самому вікну) закриває модальне вікно;
    // з клавіатури вікно закривається клавішею Escape
    <div
      role="presentation"
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="modal-title" className="card w-full max-w-md p-6">
        <h2 id="modal-title" className="text-lg font-semibold text-slate-900">
          {title}
        </h2>
        <div className="mt-3 text-sm text-slate-600">{children}</div>
        {footer && <div className="mt-6 flex justify-end gap-3">{footer}</div>}
      </div>
    </div>
  );
}

/**
 * Підтвердження перед незворотною дією (видалення, відкликання заявки).
 * @param {{open: boolean, title: string, message: React.ReactNode, confirmLabel?: string,
 *          danger?: boolean, busy?: boolean, onConfirm: () => void, onCancel: () => void}} props
 */
export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Підтвердити',
  danger = true,
  busy = false,
  onConfirm,
  onCancel,
}) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={busy ? () => {} : onCancel}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
            Скасувати
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy && <ButtonSpinner />}
            {confirmLabel}
          </button>
        </>
      }
    >
      {message}
    </Modal>
  );
}
