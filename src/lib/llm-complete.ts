import { openai } from "@/lib/openai";
import type { ModelProfile } from "@/lib/model-config";

/**
 * One prompt in, one string out.
 *
 * Exists to replace `sendToChatbase(prompt)` at the call sites that
 * only ever wanted a completion — Chatbase was being used as an LLM
 * proxy there, with a knowledge base nobody was relying on and an
 * 8,000-character message cap everyone was working around.
 *
 * Returns `{ response }` rather than a bare string so those call sites
 * keep reading `result.response` and the diff stays one line each. The
 * shape is a migration convenience, not a design opinion.
 *
 * Goes through the shared client in lib/openai, so these calls are
 * metered like everything else — Chatbase traffic never was.
 */
export async function completeText(
  profile: ModelProfile,
  prompt: string
): Promise<{ response: string }> {
  const completion = await openai.chat.completions.create({
    ...profile,
    messages: [{ role: "user", content: prompt }],
  });
  return { response: completion.choices[0]?.message?.content || "" };
}
