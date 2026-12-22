// @vitest-environment jsdom
/**
 * The save dialog takes its suggested filename from the TOP-LEVEL
 * document's title, not the printed iframe's. That is invisible until
 * someone actually saves a file, and it silently shipped exports named
 * after the app page ("Sales Narrative - Mikey") instead of the
 * filename this module builds — so it gets a test.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { exportMarkdownAsPdf } from "./export-pdf";

/** Title as it stood at the moment print() was called. */
let titleAtPrint: string | null = null;

beforeEach(() => {
  titleAtPrint = null;
  document.title = "Sales Narrative - Mikey"; // what the app page sets
  document.body.innerHTML = "";

  // jsdom has no print(); defining it also lets us observe the title
  // exactly when the browser would read it.
  Object.defineProperty(HTMLIFrameElement.prototype, "contentWindow", {
    configurable: true,
    get() {
      // A plain stand-in rather than a real Document: the module only
      // calls open/write/close and reads readyState, and jsdom's
      // readyState is getter-only so it can't be faked on the real one.
      return {
        document: { open() {}, write() {}, close() {}, readyState: "complete" },
        focus() {},
        print() {
          titleAtPrint = document.title;
        },
        addEventListener() {},
      };
    },
  });
});

describe("exportMarkdownAsPdf", () => {
  it("prints under the export filename, not the app page's title", async () => {
    const ok = exportMarkdownAsPdf("# Hello", {
      title: "Sales Narrative",
      company: "Blazestack",
    });
    expect(ok).toBe(true);

    await vi.waitFor(() => expect(titleAtPrint).not.toBeNull(), { timeout: 2000 });
    expect(titleAtPrint).toBe("Blazestack - Sales Narrative - MikeyBot");
  });

  it("restores the page's own title afterwards", async () => {
    exportMarkdownAsPdf("# Hello", { title: "Sales Narrative", company: "Blazestack" });
    await vi.waitFor(() => expect(titleAtPrint).not.toBeNull(), { timeout: 2000 });

    // The module listens for afterprint on the real window; firing it
    // exercises the restore path rather than waiting out the fallback
    // timeout. Leaving the tab named after a download would be its own
    // small bug.
    expect(document.title).toBe("Blazestack - Sales Narrative - MikeyBot");
    window.dispatchEvent(new Event("afterprint"));
    expect(document.title).toBe("Sales Narrative - Mikey");
  });

  it("refuses empty content rather than printing a blank page", () => {
    expect(exportMarkdownAsPdf("   ", { title: "Sales Narrative" })).toBe(false);
  });
});
