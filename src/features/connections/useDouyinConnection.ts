import { useEffect, useRef, useState } from 'react';
import type { Connection, LoginResult } from '../../../shared/search';
import { api, ApiError, errorText } from '../../lib/api';

export function useDouyinConnection() {
  const [connection, setConnection] = useState<Connection | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [qr, setQr] = useState<Extract<LoginResult, { status: 'pending' }> | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const resumeAfterLogin = useRef<(() => void) | null>(null);

  async function refreshConnection() {
    try {
      const info = await api<Connection>('/api/connection');
      setConnection(info);
      return info;
    } catch {
      setConnection(null);
      return null;
    }
  }

  useEffect(() => { void refreshConnection(); }, []);

  useEffect(() => {
    if (!qr) return;
    const timer = globalThis.setInterval(() => setNow(Date.now()), 1000);
    return () => globalThis.clearInterval(timer);
  }, [qr]);

  function finishLogin() {
    setLoginOpen(false);
    const resume = resumeAfterLogin.current;
    resumeAfterLogin.current = null;
    resume?.();
  }

  function openLogin(resume?: () => void) {
    if (resume) resumeAfterLogin.current = resume;
    setLoginError('');
    setLoginOpen(true);
    void refreshConnection().then((info) => {
      if (resume && info?.state === 'connected' && resumeAfterLogin.current === resume) finishLogin();
    });
  }

  function requireLogin(resume: () => void) {
    setConnection((previous) => ({ installed: true, version: previous?.version ?? null, state: 'login-required' }));
    resumeAfterLogin.current = resume;
    setQr(null);
    setLoginError('');
    setLoginOpen(true);
  }

  async function login(action: 'start' | 'complete') {
    setLoginBusy(true);
    setLoginError('');
    if (action === 'start') setQr(null);
    try {
      const response = await api<LoginResult>(`/api/auth/${action}`, {});
      if (response.status === 'pending') {
        setQr(response);
        const checkedAt = Date.now();
        setNow(checkedAt);
        setRetryAt(action === 'start' ? 0 : checkedAt + response.retryAfterSeconds * 1000);
        if (action === 'complete') setLoginError('抖音还在等待扫码确认，请稍后再检查。');
        return;
      }
      setQr(null);
      setConnection((previous) => ({ installed: true, version: previous?.version ?? null, state: 'connected' }));
      finishLogin();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'QR_EXPIRED') setQr(null);
      setLoginError(errorText(error));
    } finally {
      setLoginBusy(false);
    }
  }

  return {
    connection,
    loginOpen,
    loginBusy,
    loginError,
    qr,
    waitSeconds: Math.max(0, Math.ceil((retryAt - now) / 1000)),
    qrExpired: Boolean(qr?.expiresAt && Date.parse(qr.expiresAt) <= now),
    refreshConnection,
    openLogin,
    requireLogin,
    login,
    closeLogin() { if (!loginBusy) setLoginOpen(false); },
    cancelPendingLogin() { resumeAfterLogin.current = null; },
  };
}
