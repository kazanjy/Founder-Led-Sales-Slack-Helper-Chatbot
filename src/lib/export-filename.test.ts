import { describe, it, expect } from "vitest";
import { exportFilename } from "./export-filename";

describe("exportFilename", () => {
  it("builds company - asset - MikeyBot", () => {
    expect(exportFilename("Blazestack", "Sales Narrative")).toBe(
      "Blazestack - Sales Narrative - MikeyBot"
    );
  });

  it("drops the company when there isn't one, keeping the rest", () => {
    expect(exportFilename(null, "Sales Narrative")).toBe("Sales Narrative - MikeyBot");
  });

  it("does not stutter when the asset already leads with the company", () => {
    expect(exportFilename("Helium", "Helium AE Hiring Profile")).toBe(
      "Helium AE Hiring Profile - MikeyBot"
    );
  });

  it("matches the company case-insensitively when de-duping", () => {
    expect(exportFilename("Blazestack", "blazestack sales deck")).toBe(
      "blazestack sales deck - MikeyBot"
    );
  });

  it("strips characters a filesystem would reject", () => {
    expect(exportFilename("Smith/Jones", 'Q4: "Pipeline" Review')).toBe(
      "Smith Jones - Q4 Pipeline Review - MikeyBot"
    );
  });

  it("collapses the whitespace that creeps into generated titles", () => {
    expect(exportFilename("Acme", "  Sales   Motion  ")).toBe(
      "Acme - Sales Motion - MikeyBot"
    );
  });

  it("falls back when the asset name is empty", () => {
    expect(exportFilename("Acme", "   ", "Document")).toBe("Acme - Document - MikeyBot");
  });

  it("keeps hyphens inside an asset name", () => {
    expect(exportFilename("Acme", "Pre-Call Checklist")).toBe(
      "Acme - Pre-Call Checklist - MikeyBot"
    );
  });

  it("truncates a runaway title without losing the company or the suffix", () => {
    const out = exportFilename("Acme", "x".repeat(300));
    expect(out.startsWith("Acme - ")).toBe(true);
    expect(out.endsWith(" - MikeyBot")).toBe(true);
  });
});
