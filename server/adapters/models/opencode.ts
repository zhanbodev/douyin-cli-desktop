import { AppError } from '../../lib/errors.ts';
import { cliFailure, runCli, withCliWorkspace } from './cli.ts';
import { invalidResponse } from './http.ts';
import { object, promptText, type ModelAdapter } from './types.ts';

const cli = { executable: 'opencode', name: 'OpenCode', pathVariable: 'DOUYIN_DESK_OPENCODE_PATH' };
const agent = 'workbench-analysis';
const permission = { '*': 'deny' };
const config = {
  share: 'disabled', autoupdate: false, permission,
  agent: { [agent]: { mode: 'primary', description: 'Text-only workbench analysis', permission } },
};

export const opencodeAdapter: ModelAdapter = ({ model }) => {
  if (!/^[^/\s]+\/[^\s]+$/.test(model)) throw new AppError('MODEL_NAME', '请输入 OpenCode 模型标识，格式为 provider/model。', 400);
  return {
    model,
    generate: (prompt) => withCliWorkspace(async (directory) => {
      const output = await runCli(cli, ['run', '--pure', '--format', 'json', '--agent', agent, `--model=${model}`], promptText(prompt), directory, {
        XDG_CACHE_HOME: process.env.XDG_CACHE_HOME,
        XDG_CONFIG_HOME: directory,
        XDG_DATA_HOME: process.env.XDG_DATA_HOME,
        XDG_STATE_HOME: directory,
        OPENCODE_DB: ':memory:',
        OPENCODE_CONFIG_CONTENT: JSON.stringify(config),
        OPENCODE_DISABLE_PROJECT_CONFIG: '1',
        OPENCODE_DISABLE_CLAUDE_CODE: '1',
        OPENCODE_DISABLE_AUTOUPDATE: '1',
      });

      const text: string[] = [];
      for (const line of output.split('\n').filter((entry) => entry.trim())) {
        let event: Record<string, unknown> | undefined;
        try {
          event = object(JSON.parse(line));
        } catch {
          throw invalidResponse();
        }
        if (event?.type === 'error') throw cliFailure(cli.name, JSON.stringify(event.error));
        const part = object(event?.part);
        if (event?.type === 'text' && typeof part?.text === 'string') text.push(part.text);
      }
      if (!text.length) throw invalidResponse();
      return text.join('\n');
    }),
  };
};
