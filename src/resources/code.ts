/**
 * Running code in the install's sandbox (Experts 1.2 with Agentic Experts,
 * `POST /api/v1/toolbox/code-runs`).
 *
 * One script, its files, and what it printed. Each call gets a sealed
 * container of its own with no network, removed when the call ends, and
 * nothing is kept. Files are under `in/`; a script answers by printing.
 *
 * It is off on every install until an admin names your key's account in the
 * Toolbox policy (`code_run_people`): an `ExpertsPermissionError` until then.
 *
 * What a script prints can carry whatever was in its files. Treat it as
 * untrusted, as you would the files.
 */

import type { Transport } from "../http.js";
import type { CodeRun } from "../types.js";

export interface RunCodeOptions {
  /** Files the script reads at `in/<name>`: 10 at most, 10 MB in all. Text is written as UTF-8. */
  files?: Record<string, Uint8Array | string>;
  /**
   * When to stop the script, 1 to 60 (default 30). Past 45, give the client a
   * longer `timeout` too: its default is 60 seconds for the whole request.
   */
  timeoutSeconds?: number;
  /** 128 to 1024 (default 256). The install's own limit may be lower. */
  memoryMb?: number;
  signal?: AbortSignal;
}

type Raw = Record<string, unknown>;

const text = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function toCodeRun(raw: unknown): CodeRun {
  const r = (raw && typeof raw === "object" ? raw : {}) as Raw;
  const exitCode = num(r.exitCode);
  const timedOut = r.timedOut === true;
  return {
    ok: exitCode === 0 && !timedOut,
    exitCode,
    stdout: text(r.stdout),
    stderr: text(r.stderr),
    truncated: r.stdoutTruncated === true || r.stderrTruncated === true,
    timedOut,
    ms: num(r.ms) ?? 0,
  };
}

export async function runCode(
  transport: Transport,
  language: "python" | "node",
  code: string,
  options: RunCodeOptions = {},
): Promise<CodeRun> {
  const body: Raw = { language, code };
  if (options.files !== undefined) {
    body.files = Object.entries(options.files).map(([path, content]) => ({
      path,
      content_b64: Buffer.from(content as Uint8Array).toString("base64"),
    }));
  }
  if (options.timeoutSeconds !== undefined) body.timeout_s = options.timeoutSeconds;
  if (options.memoryMb !== undefined) body.memory_mb = options.memoryMb;
  // A run changes nothing outside its container, so a busy or starting
  // sandbox (429, 503) is tried again like any read
  return toCodeRun(
    await transport.request({ method: "POST", path: "/api/v1/toolbox/code-runs", body, signal: options.signal }),
  );
}
