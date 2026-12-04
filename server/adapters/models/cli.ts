import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { AppError } from '../../lib/errors.ts';

export interface ModelCli {
  executable: string;
  name: string;
  pathVariable: string;
}

export async function withCliWorkspace<T>(run: (directory: string) => Promise<T>) {
  const directory = await mkdtemp(join(tmpdir(), 'douyin-model-'));
  try {
    return await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const runtimeVariables = [
  'PATH', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'SYSTEMROOT', 'WINDIR', 'COMSPEC',
  'TMPDIR', 'TMP', 'TEMP', 'LANG', 'LC_ALL', 'HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY',
  'https_proxy', 'http_proxy', 'no_proxy', 'SSL_CERT_FILE', 'NODE_EXTRA_CA_CERTS',
];

export function cliFailure(name: string, diagnostic: string): AppError {
  if (/\b401\b|missing_credential|unauthenticated|authenticationerror|not logged in|log(?:in| in) required|invalid[_ ]api[_ ]key/i.test(diagnostic)) {
    return new AppError('MODEL_AUTH', `${name} 未通过认证，请检查该工具的登录状态或 API Key。`, 502);
  }
  if (/\b429\b|rate[_ ]limit|insufficient[_ ]quota/i.test(diagnostic)) {
    return new AppError('MODEL_RATE_LIMIT', `${name} 暂时限流或额度不足，请稍后再试。`, 429);
  }
  return new AppError('MODEL_CLI_FAILED', `${name} 未能完成请求，请检查 CLI 版本、登录状态和模型名称。`, 502);
}

export function runCli(cli: ModelCli, args: string[], input: string, cwd: string, overrides: NodeJS.ProcessEnv = {}) {
  const binary = process.env[cli.pathVariable] || cli.executable;
  if (binary !== cli.executable && !isAbsolute(binary)) {
    throw new AppError('MODEL_CLI_PATH', `${cli.name} 的可执行文件路径必须是绝对路径。`, 500);
  }
  const env = Object.fromEntries(runtimeVariables.map((name) => [name, process.env[name]]));
  return new Promise<string>((resolve, reject) => {
    const process = execFile(binary, args, {
      cwd, env: { ...env, ...overrides },
      timeout: 180_000, killSignal: 'SIGKILL', maxBuffer: 2 * 1024 * 1024, windowsHide: true,
    }, (error, stdout, stderr) => {
      if (!error) return resolve(stdout.trim());
      if (error.code === 'ENOENT') {
        return reject(new AppError('MODEL_CLI_MISSING', `找不到 ${cli.name}，请先安装并让本地服务可在 PATH 中找到它。`, 503));
      }
      if (error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
        return reject(new AppError('MODEL_OUTPUT', `${cli.name} 返回的内容过长。`, 502));
      }
      if (error.killed) return reject(new AppError('MODEL_TIMEOUT', `${cli.name} 响应超时，请稍后重试。`, 504));
      return reject(cliFailure(cli.name, stderr + '\n' + stdout));
    });
    process.stdin?.on('error', () => {});
    process.stdin?.end(input);
  });
}
