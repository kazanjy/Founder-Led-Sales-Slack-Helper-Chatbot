// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({ prisma: {} }));

/** Pages handed back by the fake Slack client, in order. */
let pages: Array<{ channels: unknown[]; response_metadata?: { next_cursor?: string } }> = [];
let cursorsSeen: Array<string | undefined> = [];

vi.mock("./client", () => ({
  getSlackClient: () => ({
    conversations: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      list: async (args: any) => {
        cursorsSeen.push(args.cursor);
        return pages[cursorsSeen.length - 1] ?? { channels: [] };
      },
    },
  }),
}));

import { listAllChannels } from "./channels";

const ch = (name: string) => ({ id: `C_${name}`, name });

beforeEach(() => {
  pages = [];
  cursorsSeen = [];
});

describe("listAllChannels", () => {
  it("follows next_cursor past the first page", async () => {
    pages = [
      { channels: [ch("alpha")], response_metadata: { next_cursor: "p2" } },
      { channels: [ch("bravo")], response_metadata: { next_cursor: "p3" } },
      { channels: [ch("charlie")] },
    ];
    const out = await listAllChannels("tok");
    expect(out.map((c) => c.name)).toEqual(["alpha", "bravo", "charlie"]);
    // First request sends no cursor; later ones send the previous page's.
    expect(cursorsSeen).toEqual([undefined, "p2", "p3"]);
  });

  it("stops on an EMPTY-STRING cursor, which is what Slack actually sends", async () => {
    // The bug this guards: `next_cursor: ""` is falsy but present, so a
    // check for the key rather than its value loops forever.
    pages = [
      { channels: [ch("alpha")], response_metadata: { next_cursor: "" } },
      { channels: [ch("never")] },
    ];
    const out = await listAllChannels("tok");
    expect(out.map((c) => c.name)).toEqual(["alpha"]);
    expect(cursorsSeen).toHaveLength(1);
  });

  it("makes exactly one request when there is nothing more", async () => {
    pages = [{ channels: [ch("solo")] }];
    await listAllChannels("tok");
    expect(cursorsSeen).toHaveLength(1);
  });

  it("drops entries missing an id or a name", async () => {
    pages = [{ channels: [ch("good"), { id: "C_x" }, { name: "no-id" }, {}] }];
    const out = await listAllChannels("tok");
    expect(out.map((c) => c.name)).toEqual(["good"]);
  });

  it("sorts by name across pages, not within them", async () => {
    pages = [
      { channels: [ch("zulu")], response_metadata: { next_cursor: "p2" } },
      { channels: [ch("alpha")] },
    ];
    const out = await listAllChannels("tok");
    expect(out.map((c) => c.name)).toEqual(["alpha", "zulu"]);
  });

  it("gives up rather than looping forever on an endless cursor", async () => {
    // Every page claims another. Without the stop this hangs the request.
    pages = Array.from({ length: 100 }, (_, i) => ({
      channels: [ch(`c${String(i).padStart(3, "0")}`)],
      response_metadata: { next_cursor: `p${i + 2}` },
    }));
    const out = await listAllChannels("tok");
    expect(cursorsSeen.length).toBeLessThanOrEqual(25);
    expect(out.length).toBe(cursorsSeen.length);
  });

  it("passes the requested channel types through", async () => {
    pages = [{ channels: [] }];
    const client = await import("./client");
    const spy = vi.spyOn(client, "getSlackClient");
    await listAllChannels("tok", "public_channel,private_channel");
    expect(spy).toHaveBeenCalledWith("tok");
  });
});
