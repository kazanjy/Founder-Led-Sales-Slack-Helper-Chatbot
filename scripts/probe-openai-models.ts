/**
 * What can our key actually reach, and which parameters still work?
 *
 *   npx tsx scripts/probe-openai-models.ts
 *   npx tsx scripts/probe-openai-models.ts gpt-6.2-sol gpt-6-luna
 *
 * Needs OPENAI_API_KEY. Every probe is a few tokens; a full run costs
 * well under a cent.
 *
 * This exists because a model swap fails in two very different ways. A
 * wrong model ID fails loudly on the first call. A parameter the new
 * model quietly ignores fails silently and forever — and one of the
 * parameters below, stream_options.include_usage, is the only reason
 * streaming calls report any tokens at all. If a new model drops it,
 * every streaming route starts logging zero tokens and reads as free
 * in /admin/llm-spend, which is the opposite of the truth.
 *
 * Deliberately builds its own OpenAI client rather than importing
 * lib/openai: that one is wrapped in the metering layer and would
 * write a row to llm_calls for every probe, polluting real spend data
 * with synthetic calls.
 */

import OpenAI from "openai";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/** Candidates to probe when none are given on the command line. */
const DEFAULT_CANDIDATES = ["gpt-5.5", "gpt-6.2-sol", "gpt-6.3-astra", "gpt-6-luna"];

type Probe = {
  name: string;
  why: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  run: (model: string) => Promise<any>;
  /** Optional extra assertion beyond "it didn't throw". */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  verify?: (result: any) => string | null;
};

const HI = [{ role: "user" as const, content: "Say OK." }];

const PROBES: Probe[] = [
  {
    name: "baseline",
    why: "model id is valid and reachable at all",
    run: (model) => openai.chat.completions.create({ model, messages: HI }),
  },
  {
    name: "max_completion_tokens",
    why: "used across the app to bound output",
    run: (model) =>
      openai.chat.completions.create({ model, messages: HI, max_completion_tokens: 16 }),
  },
  {
    name: "response_format json_object",
    why: "discovery questions, extend-stream and others parse strict JSON",
    run: (model) =>
      openai.chat.completions.create({
        model,
        messages: [{ role: "user", content: 'Reply with {"ok":true}' }],
        response_format: { type: "json_object" },
      }),
    verify: (r) => {
      const text = r?.choices?.[0]?.message?.content ?? "";
      try {
        JSON.parse(text);
        return null;
      } catch {
        return `returned non-JSON: ${String(text).slice(0, 40)}`;
      }
    },
  },
  {
    name: "temperature",
    why: "set on a handful of older call sites",
    run: (model) =>
      openai.chat.completions.create({ model, messages: HI, temperature: 0.5 }),
  },
  {
    name: "reasoning_effort",
    why: "the new control; needed if we tune effort per deliverable",
    run: (model) =>
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      openai.chat.completions.create({ model, messages: HI, reasoning_effort: "low" } as any),
  },
  {
    name: "stream usage  ** METERING **",
    why: "without include_usage, streaming routes log zero tokens",
    run: async (model) => {
      const stream = await openai.chat.completions.create({
        model,
        messages: HI,
        stream: true,
        stream_options: { include_usage: true },
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let usage: any = null;
      for await (const chunk of stream) {
        if (chunk?.usage) usage = chunk.usage;
      }
      return { usage };
    },
    verify: (r) =>
      r?.usage?.prompt_tokens != null
        ? null
        : "stream finished with NO usage block — metering would report zero",
  },
];

function errText(err: unknown): string {
  const e = err as { status?: number; message?: string };
  const msg = (e?.message || String(err)).replace(/\s+/g, " ");
  return `${e?.status ? `${e.status} ` : ""}${msg.slice(0, 110)}`;
}

async function probeModel(model: string) {
  console.log(`\n── ${model} ${"─".repeat(Math.max(0, 54 - model.length))}`);
  for (const probe of PROBES) {
    process.stdout.write(`  ${probe.name.padEnd(30)}`);
    try {
      const result = await probe.run(model);
      const complaint = probe.verify?.(result);
      console.log(complaint ? `FAIL  ${complaint}` : "ok");
      if (complaint) console.log(`${" ".repeat(34)}(${probe.why})`);
    } catch (err) {
      console.log(`FAIL  ${errText(err)}`);
      console.log(`${" ".repeat(34)}(${probe.why})`);
      // No point probing parameters on a model we can't reach.
      if (probe.name === "baseline") return;
    }
  }
}

async function main() {
  if (!process.env.OPENAI_API_KEY) {
    console.error("OPENAI_API_KEY is not set.");
    process.exit(1);
  }

  console.log("=== models this key can reach ===");
  try {
    const list = await openai.models.list();
    const ids = list.data.map((m) => m.id).sort();
    // The catalog includes embeddings, audio and image models; the
    // chat-shaped ones are what matter here, but print the count so a
    // missing model is distinguishable from a filtered one.
    const chatish = ids.filter((id) => /^(gpt|o\d|chatgpt)/i.test(id));
    console.log(`${ids.length} total, ${chatish.length} chat-shaped:\n`);
    for (const id of chatish) console.log(`  ${id}`);
  } catch (err) {
    console.error(`could not list models: ${errText(err)}`);
  }

  const candidates = process.argv.slice(2).length
    ? process.argv.slice(2)
    : DEFAULT_CANDIDATES;

  console.log(`\n=== parameter compatibility ===`);
  for (const model of candidates) await probeModel(model);

  console.log(
    "\nAnything marked FAIL has to be fixed at the call sites BEFORE that\n" +
      "model goes live. The stream-usage probe is the one that fails quietly."
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
