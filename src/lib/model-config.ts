import type { ReasoningEffort } from "openai/resources/shared";

/**
 * Which model does which job.
 *
 * One place, because the alternative is a model string typed into
 * seventy-eight files: the last migration left `gpt-5.5` scattered
 * across every route, and a model's price, parameters and capabilities
 * all change together. Call sites spread a profile rather than naming
 * a model:
 *
 *   await openai.chat.completions.create({
 *     ...MODELS.narrative,
 *     messages: [{ role: "user", content: prompt }],
 *   });
 *
 * Effort is the cost lever within a model, and it is billed: reasoning
 * tokens count as output tokens, so `high` on a short job is money for
 * nothing. The levels here are starting points to be tuned against real
 * output, not settled facts.
 *
 * TWO CAPABILITY LIMITS make this a routing table rather than a
 * preference:
 *
 *  - Sol does not do function calling through Chat Completions. The four
 *    agent runtimes (deals, web, coaching, gtm) need `toolCalling` until
 *    they move to the Responses API.
 *  - Sol rejects `temperature` outright, and rejects reasoning_effort
 *    "none". Luna accepts `temperature` only at effort "none". So the
 *    ~17 extraction call sites that pass a temperature belong on
 *    `extraction`, not on Sol.
 */

export interface ModelProfile {
  model: string;
  reasoning_effort?: ReasoningEffort;
}

export const MODELS = {
  /** Long-form documents a founder sends. The product itself. */
  narrative: { model: "gpt-6.2-sol", reasoning_effort: "high" },

  /** Derived sales collateral: sequences, scripts, questions, decks. */
  salesContent: { model: "gpt-6.2-sol", reasoning_effort: "medium" },

  /** Short writing where shape matters more than depth: titles, taglines. */
  shortform: { model: "gpt-6.2-sol", reasoning_effort: "low" },

  /**
   * The in-app chat's DIRECT path. Lower effort than the document jobs
   * on purpose: reasoning happens BEFORE the first token, so on a
   * surface where someone is watching text appear, effort buys quality
   * at the cost of a silent pause. If chat starts feeling sluggish,
   * drop this to "low" before touching anything else.
   */
  chat: { model: "gpt-6.2-sol", reasoning_effort: "medium" },

  /** OCR cleanup, field extraction, parsing. Accepts temperature. */
  extraction: { model: "gpt-6-luna", reasoning_effort: "none" },

  /** Judgement calls on short inputs: triage, classification, routing. */
  classification: { model: "gpt-6-luna", reasoning_effort: "low" },

  /**
   * Anything passing `tools` to Chat Completions. NOT a preference —
   * Sol returns an error for function calling on this endpoint.
   */
  toolCalling: { model: "gpt-5.5" },
} as const satisfies Record<string, ModelProfile>;
