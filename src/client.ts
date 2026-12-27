/**
 * The server-side client.
 *
 * Holds the `sk-` API key, which is a full user identity on the install — so
 * it belongs on a server and nowhere else. To put a chatbox on a public page,
 * use `sessions.create()` to mint a short-lived browser token and hand THAT
 * to the page; see `@klv-ai/experts/browser`.
 */

import { Transport, type TransportOptions } from "./http.js";
import { runCode, type RunCodeOptions } from "./resources/code.js";
import { Conversations } from "./resources/conversations.js";
import { decide, type DecideOptions, type DecisionQuestion } from "./resources/decisions.js";
import { Experts } from "./resources/experts.js";
import { Knowledge } from "./resources/knowledge.js";
import { Sessions } from "./resources/sessions.js";
import type { CodeRun, Decision } from "./types.js";

export interface ExpertsClientOptions extends Omit<TransportOptions, "token"> {
  /** Your `sk-` key. Server-side only. */
  apiKey: string;
  /** The install's gateway, e.g. https://experts.acme.com */
  baseUrl: string;
}

export class ExpertsClient {
  readonly conversations: Conversations;
  readonly experts: Experts;
  readonly knowledge: Knowledge;
  readonly sessions: Sessions;
  /** Escape hatch for endpoints this SDK does not wrap yet. */
  readonly transport: Transport;

  constructor(options: ExpertsClientOptions) {
    if (!options.apiKey) throw new Error("apiKey is required");
    if (typeof window !== "undefined" && typeof document !== "undefined") {
      // Not a hypothetical: `Authorization: Bearer sk-...` now works, which
      // makes putting the key in front-end code a one-line change. The server
      // also withholds CORS headers from key-authenticated requests so this
      // fails loudly in development rather than shipping.
      throw new Error(
        "ExpertsClient holds an API key and must not run in a browser. Mint a " +
          "session token on your server with sessions.create(), then use " +
          "ExpertsBrowserClient from '@klv-ai/experts/browser'.",
      );
    }
    this.transport = new Transport(options);
    this.conversations = new Conversations(this.transport);
    this.experts = new Experts(this.transport);
    this.knowledge = new Knowledge(this.transport);
    this.sessions = new Sessions(this.transport);
  }

  /**
   * Ask the install's decision model named questions about a case (Experts
   * 1.2). `questions` is `{name: {type, instructions, criteria}}`; answers
   * come back by name: `decision.answers.kind.choice` and `.probability` for a
   * choice question. See `resources/decisions`.
   */
  decide(
    state: string | Record<string, unknown> | unknown[],
    questions: Record<string, DecisionQuestion>,
    options: DecideOptions = {},
  ): Promise<Decision> {
    return decide(this.transport, state, questions, options);
  }

  /**
   * Run a script in the install's sandbox (Experts 1.2): sealed, no network,
   * nothing kept. It reads your `files` at `in/<name>` and answers by
   * printing: `run.ok`, `run.stdout`. A script that fails is a result, not an
   * error. An admin names your key's account first. See `resources/code`.
   */
  runCode(language: "python" | "node", code: string, options: RunCodeOptions = {}): Promise<CodeRun> {
    return runCode(this.transport, language, code, options);
  }
}
