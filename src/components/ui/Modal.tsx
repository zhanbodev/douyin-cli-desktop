import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useToast } from './Toast';
import { Icon } from './ui';

export function Modal({ children, title, onClose }: { children: ReactNode; title: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { attachDialog } = useToast();

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    const detach = attachDialog(element);
    return () => {
      element.close();
      detach();
    };
  }, [attachDialog]);
  return (
    <dialog ref={dialog} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal-content">
        <div className="modal-heading"><h2 id={titleId}>{title}</h2><button type="button" className="icon-button" aria-label="关闭" onClick={onClose}><Icon name="close" /></button></div>
        {children}
      </div>
    </dialog>
  );
}
