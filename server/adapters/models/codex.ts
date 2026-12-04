import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runCli, withCliWorkspace } from './cli.ts';
import { invalidResponse } from './http.ts';
import { promptText, type ModelAdapter } from './types.ts';

const cli = { executable: 'codex', name: 'Codex CLI', pathVariable: 'DOUYIN_DESK_CODEX_PATH' };

export const codexAdapter: ModelAdapter = ({ model }) => ({
  model,
  generate: (prompt) => withCliWorkspace(async (directory) => {
    const output = join(directory, 'answer.txt');
    await runCli(cli, [
      'exec', '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral', '--ignore-user-config', '--ignore-rules',
      '--disable', 'shell_tool', '--disable', 'plugins', '--disable', 'multi_agent', '--disable', 'multi_agent_v2',
      '-c', 'web_search="disabled"', '-c', 'approval_policy="never"', '--output-last-message', output,
      ...(model ? [`--model=${model}`] : []), '-',
    ], promptText(prompt), directory, { CODEX_HOME: process.env.CODEX_HOME });
    return readFile(output, 'utf8').catch(() => { throw invalidResponse(); });
  }),
});
