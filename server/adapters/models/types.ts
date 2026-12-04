import type { ModelInput } from '../../../shared/models.ts';

export interface ModelPrompt {
  instructions: string;
  input: string;
}

export interface ModelConnection {
  model: string;
  baseUrl?: string;
  apiKey?: string;
  generate(prompt: ModelPrompt): Promise<unknown>;
}

export type ModelAdapter = (input: ModelInput, previous?: ModelConnection) => ModelConnection;

export function promptText(prompt: ModelPrompt) {
  return `${prompt.instructions}\n\n${prompt.input}`;
}

export function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}
