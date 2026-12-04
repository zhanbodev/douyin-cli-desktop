import { cliFailure, runCli, withCliWorkspace } from './cli.ts';
import { invalidResponse } from './http.ts';
import { object, type ModelAdapter } from './types.ts';

const cli = { executable: 'claude', name: 'Claude Code', pathVariable: 'DOUYIN_DESK_CLAUDE_PATH' };

export const claudeAdapter: ModelAdapter = ({ model }) => ({
  model,
  generate: (prompt) => withCliWorkspace(async (directory) => {
    const raw = await runCli(cli, [
      '--print', '--output-format', 'json', '--tools', '', '--restricted', '--strict-mcp-config',
      '--mcp-config', '{"mcpServers":{}}', '--disable-slash-commands', '--no-session-persistence',
      '--system-prompt', prompt.instructions,
      ...(model ? [`--model=${model}`] : []),
    ], prompt.input, directory, {
      CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR,
      ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
      ANTHROPIC_BASE_URL: process.env.ANTHROPIC_BASE_URL,
    });
    let result: Record<string, unknown> | undefined;
    try {
      result = object(JSON.parse(raw));
    } catch {
      throw invalidResponse();
    }
    if (result?.is_error) throw cliFailure(cli.name, String(result.result ?? result.subtype));
    return result?.result;
  }),
});
