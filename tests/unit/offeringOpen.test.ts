/**
 * #79: a page opened from an Offering greets the visitor with what they
 * picked. The gallery opens `?offering=<id>#s=…`; the page trusts that id
 * only when the entry is listed and its recipe is exactly the page's link,
 * so a hand-made address can't put a curated title on another recipe.
 * While its program runs, "Run its program" reads "Stop the program".
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { listed, OFFERING_NEXT, OFFERING_PARAM, offeringFor, offeringUrl, type OfferingsFile } from "../../src/ui/offeringsModel";
import { runLabel, RUN_INSTEAD_LABEL, RUN_LABEL, STOP_RUN_LABEL } from "../../src/ui/remixActions";

const FILE = JSON.parse(readFileSync(new URL("../../src/ui/offerings.json", import.meta.url), "utf8")) as OfferingsFile;
const SITE = "http://localhost:4173/pai-sim/";

describe("opening an Offering (#79)", () => {
  it("the gallery's address names the entry and keeps its recipe as the link", () => {
    for (const e of listed(FILE)) {
      const u = new URL(offeringUrl(SITE, e));
      expect(u.origin + u.pathname).toBe(SITE);
      expect(u.searchParams.get(OFFERING_PARAM)).toBe(e.id);
      expect(u.hash).toBe(e.link);
    }
  });

  it("every listed entry is found from its own address", () => {
    for (const e of listed(FILE)) {
      const u = new URL(offeringUrl(SITE, e));
      expect(offeringFor(FILE, u.searchParams.get(OFFERING_PARAM), u.hash)).toEqual(e);
    }
  });

  it("an address whose recipe isn't the entry's gets no Offering", () => {
    const [a, b] = listed(FILE);
    expect(a && b).toBeTruthy();
    expect(offeringFor(FILE, a!.id, b!.link)).toBeNull();
    expect(offeringFor(FILE, a!.id, `${a!.link}x`)).toBeNull();
    expect(offeringFor(FILE, a!.id, "")).toBeNull();
  });

  it("no id, an unknown id or a draft gets no Offering", () => {
    const e = listed(FILE)[0]!;
    expect(offeringFor(FILE, null, e.link)).toBeNull();
    expect(offeringFor(FILE, "", e.link)).toBeNull();
    expect(offeringFor(FILE, "no-such-entry", e.link)).toBeNull();
    const file: OfferingsFile = { entries: [{ ...e, draft: true }] };
    expect(offeringFor(file, e.id, e.link)).toBeNull();
  });

  it("the next step is plain words and points at the share button (phones show only its icon, so not by its label)", () => {
    expect(OFFERING_NEXT).toContain("share button at the top");
    expect(OFFERING_NEXT).not.toContain("Share recipe");
    expect(OFFERING_NEXT).not.toMatch(/remix|policy|MJCF|hash/i);
  });

  it("the run button reads \"Stop the program\" while the program runs", () => {
    expect(runLabel(false, true)).toBe(STOP_RUN_LABEL);
    expect(runLabel(true, true)).toBe(STOP_RUN_LABEL);
    expect(runLabel(false, false)).toBe(RUN_LABEL);
    expect(runLabel(true, false)).toBe(RUN_INSTEAD_LABEL);
  });
});
