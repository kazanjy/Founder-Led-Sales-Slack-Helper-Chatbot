/**
 * Recompute costUsd on llm_calls under the current price map.
 *
 *   npx tsx scripts/recompute-llm-costs.ts          # dry run, prints the diff
 *   npx tsx scripts/recompute-llm-costs.ts --apply  # writes
 *
 * This is why the table stores token counts next to costUsd. Tokens come
 * from the API and are exact; prices are a table we maintain and got
 * wrong — v1 had gpt-5.5 output at $15 against a real $30, so every
 * figure on /admin/llm-spend understated output by half. Nothing needs
 * re-measuring: the same tokens repriced give the true number.
 *
 * Safe to re-run. Rows already at the current PRICE_VERSION whose cost
 * matches are left alone, so a second run is a no-op.
 */

import { prisma } from "@/lib/db";
import { computeCostUsd, PRICE_VERSION } from "@/lib/llm-meter";

const APPLY = process.argv.includes("--apply");
const BATCH = 500;

// Floating point: don't rewrite a row over a rounding difference.
const CENT_OF_A_CENT = 0.000001;

async function main() {
  const total = await prisma.llmCall.count();
  console.log(`${total} rows; target price version ${PRICE_VERSION}`);
  if (total === 0) return;

  let examined = 0;
  let changed = 0;
  let oldSum = 0;
  let newSum = 0;
  const byModel = new Map<string, { rows: number; from: number; to: number }>();
  let cursor: string | undefined;

  for (;;) {
    const rows = await prisma.llmCall.findMany({
      take: BATCH,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      orderBy: { id: "asc" },
      select: {
        id: true,
        model: true,
        promptTokens: true,
        completionTokens: true,
        cachedTokens: true,
        costUsd: true,
        priceVersion: true,
      },
    });
    if (rows.length === 0) break;
    cursor = rows[rows.length - 1].id;

    for (const row of rows) {
      examined++;
      const next = computeCostUsd(
        row.model,
        row.promptTokens,
        row.completionTokens,
        row.cachedTokens
      );
      oldSum += row.costUsd;
      newSum += next;

      const drifted = Math.abs(next - row.costUsd) > CENT_OF_A_CENT;
      const stale = row.priceVersion !== PRICE_VERSION;
      if (!drifted && !stale) continue;

      const agg = byModel.get(row.model) ?? { rows: 0, from: 0, to: 0 };
      agg.rows++;
      agg.from += row.costUsd;
      agg.to += next;
      byModel.set(row.model, agg);
      changed++;

      if (APPLY) {
        await prisma.llmCall.update({
          where: { id: row.id },
          data: { costUsd: next, priceVersion: PRICE_VERSION },
        });
      }
    }
    process.stdout.write(`\r  examined ${examined}/${total}`);
  }

  const usd = (n: number) => `$${n.toFixed(2)}`;
  console.log(`\n\n${changed} of ${examined} rows ${APPLY ? "updated" : "would change"}\n`);
  console.log("  model                was        becomes    rows");
  for (const [model, a] of [...byModel.entries()].sort((x, y) => y[1].to - x[1].to)) {
    console.log(
      `  ${model.padEnd(20)} ${usd(a.from).padStart(10)} ${usd(a.to).padStart(10)} ${String(a.rows).padStart(7)}`
    );
  }
  console.log(`\n  TOTAL ${usd(oldSum)} -> ${usd(newSum)}  (${usd(newSum - oldSum)} difference)`);

  if (!APPLY) console.log("\nDry run. Re-run with --apply to write.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
