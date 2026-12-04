import { useCallback, useEffect, useRef, useState } from 'react';
import type { Connection, LoginResult } from '../../../shared/search';
import { useToast } from '../../components/ui/Toast';
import { api, ApiError, errorText } from '../../lib/api';

const expiryNotice = 'douyin-login-expired';
const loginNotice = 'douyin-login';
const checkInterval = 5 * 60 * 1000;
const qrExpiryMessage = '二维码已过期，请重新获取。';

export function useDouyinConnection() {
  const { notify, dismiss } = useToast();
  const [connection, setConnection] = useState<Connection | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [qr, setQr] = useState<Extract<LoginResult, { status: 'pending' }> | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const checking = useRef<AbortController | null>(null);
  const resumeAfterLogin = useRef<(() => void) | null>(null);

  const refreshConnection = useCallback(async (showError = false) => {
    checking.current?.abort();
    const request = new AbortController();
    checking.current = request;
    try {
      const info = await api<Connection>('/api/connection', undefined, 'GET', request.signal);
      if (request.signal.aborted) return null;
      setConnection(info);
      return info;
    } catch (error) {
      if (!request.signal.aborted && showError) notify({ id: loginNotice, tone: 'error', message: errorText(error) });
      return null;
    } finally {
      if (checking.current === request) checking.current = null;
    }
  }, [notify]);

  useEffect(() => {
    function checkStatus() {
      if (!document.hidden && !checking.current) void refreshConnection();
    }

    void refreshConnection();
    const timer = globalThis.setInterval(checkStatus, checkInterval);
    document.addEventListener('visibilitychange', checkStatus);
    globalThis.addEventListener('focus', checkStatus);
    return () => {
      globalThis.clearInterval(timer);
      document.removeEventListener('visibilitychange', checkStatus);
      globalThis.removeEventListener('focus', checkStatus);
      checking.current?.abort();
      checking.current = null;
    };
  }, [refreshConnection]);

  const expiresAt = connection?.expiresAt;
  useEffect(() => {
    if (!expiresAt) return;
    const delay = Date.parse(expiresAt) - Date.now();
    if (!Number.isFinite(delay) || delay > 2_147_483_647) return;
    const timer = globalThis.setTimeout(() => { if (!checking.current) void refreshConnection(); }, Math.max(0, delay));
    return () => globalThis.clearTimeout(timer);
  }, [expiresAt, refreshConnection]);

  useEffect(() => {
    if (!qr) return;
    const timer = globalThis.setInterval(() => setNow(Date.now()), 1000);
    return () => globalThis.clearInterval(timer);
  }, [qr]);

  const finishLogin = useCallback(() => {
    setLoginOpen(false);
    const resume = resumeAfterLogin.current;
    resumeAfterLogin.current = null;
    resume?.();
  }, []);

  const openLogin = useCallback((resume?: () => void) => {
    if (resume) resumeAfterLogin.current = resume;
    dismiss(loginNotice);
    setLoginOpen(true);
    void refreshConnection(true).then((info) => {
      if (resume && info?.state === 'connected' && resumeAfterLogin.current === resume) finishLogin();
    });
  }, [dismiss, finishLogin, refreshConnection]);

  const expired = connection?.state === 'expired';
  useEffect(() => {
    if (expired) {
      notify({
        id: expiryNotice,
        tone: 'warning',
        message: '抖音登录已过期，请重新扫码登录。',
        action: { label: '重新扫码', run: () => openLogin() },
      });
    } else {
      dismiss(expiryNotice);
    }
  }, [expired, notify, dismiss, openLogin]);

  const qrExpired = Boolean(qr?.expiresAt && Date.parse(qr.expiresAt) <= now);
  useEffect(() => {
    if (qrExpired && loginOpen) notify({ id: loginNotice, tone: 'warning', message: qrExpiryMessage });
  }, [qrExpired, loginOpen, notify]);

  function handleLoginError(error: unknown, resume: () => void) {
    if (!(error instanceof ApiError) || !['LOGIN_REQUIRED', 'LOGIN_EXPIRED'].includes(error.code)) return false;
    const state = error.code === 'LOGIN_EXPIRED' ? 'expired' : 'login-required';
    checking.current?.abort();
    setConnection((previous) => ({ installed: true, version: previous?.version ?? null, state }));
    resumeAfterLogin.current = resume;
    setQr(null);
    setLoginOpen(true);
    if (state === 'login-required') notify({ id: loginNotice, tone: 'warning', message: errorText(error) });
    return true;
  }

  async function login(action: 'start' | 'complete') {
    setLoginBusy(true);
    dismiss(loginNotice);
    if (action === 'start') {
      dismiss(expiryNotice);
      setQr(null);
    }
    try {
      const response = await api<LoginResult>(`/api/auth/${action}`, {});
      if (response.status === 'pending') {
        setQr(response);
        const checkedAt = Date.now();
        setNow(checkedAt);
        setRetryAt(action === 'start' ? 0 : checkedAt + response.retryAfterSeconds * 1000);
        if (action === 'complete') {
          notify({ id: loginNotice, tone: 'info', message: '抖音还在等待扫码确认，请稍后再检查。' });
        }
        return;
      }
      setQr(null);
      setConnection((previous) => ({ installed: true, version: previous?.version ?? null, state: 'connected' }));
      dismiss(expiryNotice);
      notify({ id: loginNotice, tone: 'success', message: '抖音已连接。' });
      finishLogin();
      void refreshConnection();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'QR_EXPIRED') {
        setQr(null);
        notify({ id: loginNotice, tone: 'warning', message: qrExpiryMessage });
      } else {
        notify({ id: loginNotice, tone: 'error', message: errorText(error) });
      }
    } finally {
      setLoginBusy(false);
    }
  }

  return {
    connection,
    loginOpen,
    loginBusy,
    qr,
    waitSeconds: Math.max(0, Math.ceil((retryAt - now) / 1000)),
    qrExpired,
    refreshConnection,
    openLogin,
    handleLoginError,
    login,
    closeLogin() { if (!loginBusy) setLoginOpen(false); },
    cancelPendingLogin() { resumeAfterLogin.current = null; },
  };
}
