/**
 * LLM Provider plugável (ADR-0004). BYO account, execução 100% local,
 * zero credencial no servidor.
 * - Default: `claude -p` (assinatura do usuário, $0).
 * - Opcional: Anthropic API key (backlog — não implementado na v1).
 */
export interface LlmProvider {
  readonly name: string;
  complete(prompt: string): Promise<string>;
}

/** Provider padrão: delega ao Claude CLI local (`claude -p`). */
export class ClaudeCliProvider implements LlmProvider {
  readonly name = "claude-cli";

  async complete(prompt: string): Promise<string> {
    const proc = Bun.spawn(["claude", "-p", prompt], {
      stdout: "pipe",
      stderr: "pipe",
    });
    const stdout = await new Response(proc.stdout).text();
    const code = await proc.exited;
    if (code !== 0) {
      const stderr = await new Response(proc.stderr).text();
      throw new Error(
        `claude -p falhou (código ${code}): ${stderr.trim() || "sem stderr"}`,
      );
    }
    return stdout.trim();
  }
}

/**
 * Resolve o provider conforme ambiente. Default = Claude CLI.
 * `LLM_PROVIDER=anthropic` fica reservado para o backlog (Anthropic API key).
 */
export function getLlmProvider(): LlmProvider {
  return new ClaudeCliProvider();
}
