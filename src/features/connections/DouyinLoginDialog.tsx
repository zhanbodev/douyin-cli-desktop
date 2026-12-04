import { Icon, Modal } from '../../components/ui/ui';
import type { useDouyinConnection } from './useDouyinConnection';

interface DouyinLoginDialogProps {
  demoEnabled: boolean | null;
  auth: ReturnType<typeof useDouyinConnection>;
}

export function DouyinLoginDialog({ demoEnabled, auth }: DouyinLoginDialogProps) {
  const { connection, loginBusy, loginError, qr, qrExpired, waitSeconds, closeLogin, refreshConnection, login } = auth;
  const connected = connection?.state === 'connected';

  return (
    <Modal title="连接官方抖音" onClose={closeLogin}>
      {connected ? <p className="notice connected-notice">已连接抖音{connection?.version ? ` · 官方 CLI ${connection.version}` : ''}。{demoEnabled ? '切换到「官方抖音」即可搜索。' : '输入关键词即可搜索。'}</p> : connection?.installed === false ? <>
        <p className="subtle">安装官方抖音 CLI 后刷新连接状态。{demoEnabled && '你也可以先用示例数据体验。'}</p>
        <div className="modal-actions"><a className="button secondary" href="https://lf-aihub.douyinpic.com/obj/developer/douyin-open-cli/douyin-open-cli-installation-guide.md" target="_blank" rel="noreferrer">官方安装指南 <Icon name="external" size={15} /></a><button className="button secondary" type="button" onClick={() => void refreshConnection()}>刷新状态</button></div>
      </> : <>
        <p className="subtle">用抖音 App 扫码并确认授权。官方 CLI 会展示本次授权范围。 <a href="https://lf3-cdn-tos.draftstatic.com/obj/ies-hotsoon-draft/microapp/86028a46-aa98-44d8-96eb-7b6add11cbe9.html" target="_blank" rel="noreferrer">接口使用说明</a></p>
        {qr && !qrExpired && <div className="qr-block"><img src={qr.qrUrl} alt="抖音登录二维码" width="208" height="208" /><p>扫码确认后，点击下方按钮。</p></div>}
        {qrExpired && <p className="notice danger">二维码已过期，请重新获取。</p>}
        {loginError && <p className="notice danger" role="alert">{loginError}</p>}
        {qr && !qrExpired ? <button className="button primary" type="button" disabled={loginBusy || waitSeconds > 0} onClick={() => void login('complete')}>{loginBusy ? '正在检查…' : waitSeconds > 0 ? `${waitSeconds} 秒后再检查` : '我已扫码确认'}</button> : <button className="button primary" type="button" disabled={loginBusy} onClick={() => void login('start')}>{loginBusy ? '正在连接…' : '获取扫码二维码'}</button>}
      </>}
    </Modal>
  );
}
