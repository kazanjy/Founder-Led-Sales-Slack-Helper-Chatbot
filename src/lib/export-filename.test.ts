import { describe, it, expect } from "vitest";
import { withCompanyTitle, withCompanySlug, companySlug } from "./export-filename";

describe("withCompanyTitle", () => {
  it("prefixes the company", () => {
    expect(withCompanyTitle("Acme Corp", "ICP Definition")).toBe("Acme Corp - ICP Definition");
  });

  it("leaves the title alone when there is no company", () => {
    expect(withCompanyTitle(null, "ICP Definition")).toBe("ICP Definition");
  });

  it("does not stutter when the title already leads with the company", () => {
    expect(withCompanyTitle("Helium", "Helium AE Hiring Profile")).toBe(
      "Helium AE Hiring Profile"
    );
  });

  it("matches the company case-insensitively when de-duping", () => {
    expect(withCompanyTitle("Acme Corp", "acme corp playbook")).toBe("acme corp playbook");
  });

  it("trims a padded title", () => {
    expect(withCompanyTitle("Acme", "  Sales Motion  ")).toBe("Acme - Sales Motion");
  });
});

describe("companySlug", () => {
  it("lowercases and hyphenates", () => {
    expect(companySlug("Acme Corp")).toBe("acme-corp");
  });

  it("drops punctuation rather than emitting it into a filename", () => {
    expect(companySlug("Smith & Co., Inc.")).toBe("smith-co-inc");
  });

  it("is empty for no company, so callers get a bare stem", () => {
    expect(companySlug(null)).toBe("");
  });
});

describe("withCompanySlug", () => {
  it("prefixes a slugged stem", () => {
    expect(withCompanySlug("Acme Corp", "icp-definition")).toBe("acme-corp-icp-definition");
  });

  it("returns the stem unchanged with no company", () => {
    expect(withCompanySlug(null, "icp-definition")).toBe("icp-definition");
  });

  it("does not double up when the stem already starts with the company", () => {
    expect(withCompanySlug("Acme Corp", "acme-corp-icp")).toBe("acme-corp-icp");
  });

  it("does not treat a longer word starting with the slug as a duplicate", () => {
    // "acme-corporation-..." is not "acme-corp-..." — the hyphen check
    // is what keeps these apart.
    expect(withCompanySlug("Acme Corp", "acme-corporation-icp")).toBe(
      "acme-corp-acme-corporation-icp"
    );
  });
});
