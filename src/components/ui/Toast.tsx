import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './ui';

interface Notice {
  id?: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  message: string;
  action?: { label: string; run: () => void };
}

type Toast = Notice & { id: string };

interface ToastContextValue {
  notify(notice: Notice): void;
  dismiss(id: string): void;
  attachDialog(dialog: HTMLDialogElement): () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const toast = useContext(ToastContext);
  if (!toast) throw new Error('ToastProvider is missing');
  return toast;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dialogs, setDialogs] = useState<HTMLDialogElement[]>([]);
  const sequence = useRef(0);
  const dismiss = useCallback((id: string) => {
    setToasts((previous) => previous.some((toast) => toast.id === id) ? previous.filter((toast) => toast.id !== id) : previous);
  }, []);
  const notify = useCallback((notice: Notice) => {
    const id = notice.id ?? `toast-${++sequence.current}`;
    setToasts((previous) => [...previous.filter((toast) => toast.id !== id).slice(-3), { ...notice, id }]);
  }, []);
  const attachDialog = useCallback((dialog: HTMLDialogElement) => {
    setDialogs((previous) => [...previous, dialog]);
    return () => setDialogs((previous) => previous.filter((entry) => entry !== dialog));
  }, []);
  const context = useMemo(() => ({ notify, dismiss, attachDialog }), [notify, dismiss, attachDialog]);
  const dialog = dialogs.at(-1);

  return <ToastContext.Provider value={context}>
    {children}
    {toasts.length > 0 && createPortal(<ToastViewport toasts={toasts} inDialog={Boolean(dialog)} onDismiss={dismiss} />, dialog ?? document.body)}
  </ToastContext.Provider>;
}

function ToastViewport({ toasts, inDialog, onDismiss }: { toasts: Toast[]; inDialog: boolean; onDismiss: (id: string) => void }) {
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = viewport.current;
    if (inDialog && element?.isConnected) element.showPopover?.();
  }, [inDialog]);

  return <div ref={viewport} className="toast-viewport" popover={inDialog ? 'manual' : undefined} aria-label="操作通知">
    {toasts.map((toast) => <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />)}
  </div>;
}

function ToastCard({ toast, onDismiss }: { toast: Toast; onDismiss: (id: string) => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const { id, tone, message, action } = toast;

  useEffect(() => {
    if (action || hovered || focused) return;
    const timer = setTimeout(() => onDismiss(id), tone === 'error' || tone === 'warning' ? 8500 : 5200);
    return () => clearTimeout(timer);
  }, [toast, hovered, focused, onDismiss, id, tone, action]);

  return <div className="toast-card" data-tone={tone} onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <span className="toast-mark" aria-hidden="true">{tone === 'success' ? <Icon name="check" size={15} /> : tone === 'info' ? 'i' : '!'}</span>
    <p className="toast-message" role={tone === 'error' || tone === 'warning' ? 'alert' : 'status'}>{message}</p>
    {action && <button className="toast-action" type="button" onClick={() => { onDismiss(id); action.run(); }}>{action.label}</button>}
    <button className="icon-button toast-close" type="button" aria-label="关闭通知" onClick={() => onDismiss(id)}><Icon name="close" size={16} /></button>
  </div>;
}
