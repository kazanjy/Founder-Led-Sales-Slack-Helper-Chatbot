import { describe, it, expect } from "vitest";
import { buildObjectionLibraryMarkdown, type ObjectionExportRow } from "./playbook-export";

const row = (over: Partial<ObjectionExportRow> = {}): ObjectionExportRow => ({
  objection: "We don't have budget this quarter",
  category: "ROI",
  handle: "Ask what the status quo costs them per quarter.",
  orgPersona: "Mid-market SaaS",
  humanPersona: "VP Sales",
  ...over,
});

describe("buildObjectionLibraryMarkdown", () => {
  it("groups by category in canonical order, not input order", () => {
    const md = buildObjectionLibraryMarkdown("Objection Library", [
      row({ category: "PRODUCT", objection: "Does it integrate?" }),
      row({ category: "NEED", objection: "Is this even a problem?" }),
    ]);
    // NEED precedes PRODUCT in CATEGORY_KEYS, regardless of input order.
    expect(md.indexOf("Is this even a problem?")).toBeLessThan(
      md.indexOf("Does it integrate?")
    );
  });

  it("omits categories with no entries rather than printing empty headings", () => {
    const md = buildObjectionLibraryMarkdown("Objection Library", [row({ category: "ROI" })]);
    expect(md).toContain("ROI & Value Justification");
    expect(md).not.toContain("Need & Problem Recognition");
  });

  it("still exports an entry whose category is not in the map", () => {
    const md = buildObjectionLibraryMarkdown("Objection Library", [
      row({ category: "WILDCARD", objection: "Something unmapped" }),
    ]);
    expect(md).toContain("Something unmapped");
  });

  it("hides the persona when the library has only one", () => {
    const md = buildObjectionLibraryMarkdown("Objection Library", [row(), row({ objection: "Too expensive" })]);
    expect(md).not.toContain("**Persona:**");
  });

  it("shows the persona once the library covers more than one", () => {
    const md = buildObjectionLibraryMarkdown("Objection Library", [
      row(),
      row({ objection: "Too expensive", humanPersona: "CFO" }),
    ]);
    expect(md).toContain("**Persona:**");
    expect(md).toContain("CFO");
  });

  it("orders entries within a category by sortOrder", () => {
    const md = buildObjectionLibraryMarkdown("Objection Library", [
      row({ objection: "Second", sortOrder: 2 }),
      row({ objection: "First", sortOrder: 1 }),
    ]);
    expect(md.indexOf("First")).toBeLessThan(md.indexOf("Second"));
  });

  it("includes the handle and notes", () => {
    const md = buildObjectionLibraryMarkdown("Objection Library", [
      row({ handle: "Reframe around cost of inaction.", notes: "Works best after discovery." }),
    ]);
    expect(md).toContain("Reframe around cost of inaction.");
    expect(md).toContain("Works best after discovery.");
  });

  it("produces nothing but the shell for an empty library", () => {
    const md = buildObjectionLibraryMarkdown("Objection Library", []);
    expect(md).toContain("Objection Library");
    expect(md).not.toContain("**Handle:**");
  });
});
