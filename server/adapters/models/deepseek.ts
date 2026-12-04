import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AppError } from '../../lib/errors.ts';
import { runCli, withCliWorkspace } from './cli.ts';
import { promptText, type ModelAdapter } from './types.ts';

const cli = { executable: 'dsh', name: 'DeepSeek Harness', pathVariable: 'DOUYIN_DESK_DSH_PATH' };

const disabledEntries = [
  'tool-bash', 'tool-pwsh', 'tool-fs', 'tool-fs-search', 'tool-web', 'tool-skill',
  'tool-plugin-manager', 'tool-subagent', 'tool-subagent-fork', 'tool-subagent-control',
  'tool-agent-team', 'tool-workflow', 'tool-working-directory', 'agent-instructions',
  'skill-filesystem', 'session-log-deepseek',
];

export const deepseekAdapter: ModelAdapter = (input, previous) => {
  const apiKey = input.apiKey?.trim() || previous?.apiKey;
  if (apiKey && !/^[\x21-\x7e]+$/.test(apiKey)) {
    throw new AppError('MODEL_KEY', '请输入有效的 DeepSeek API Key。', 400);
  }
  return {
    model: input.model, apiKey,
    generate: (prompt) => withCliWorkspace(async (directory) => {
      const key = apiKey || process.env.DEEPSEEK_API_KEY;
      if (!key) throw new AppError('MODEL_KEY', '请填写 DeepSeek API Key，或给本地服务设置 DEEPSEEK_API_KEY。', 400);
      const patch = join(directory, 'analysis.yml');
      const disabled = disabledEntries.map((id) => `- id: ${id}\n  disabled: true`).join('\n');
      const modelOverride = input.model
        ? `\n- id: agent-default-model\n  config:\n    provider: deepseek-official\n    model: ${JSON.stringify(input.model)}`
        : '';
      await writeFile(patch, disabled + modelOverride + '\n');
      return runCli(cli, [
        '--profile', 'headless', '--patch', patch, '--permission-mode', 'read-only', '--approval-policy', 'never', '-',
      ], promptText(prompt), directory, {
        DSH_HOME: join(directory, 'harness'), DSH_TELEMETRY_DISABLED: '1', DEEPSEEK_API_KEY: key,
      });
    }),
  };
};
