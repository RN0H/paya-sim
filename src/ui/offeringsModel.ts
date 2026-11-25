/**
 * A8 Offerings: the pure part (no DOM, unit-tested in Node).
 *
 * Offerings is a small curated gallery for someone who opens Paya Sim with no
 * link. The list is a static JSON file in the repo (`offerings.json`, written
 * by `scripts/offerings.mjs`); every entry is an ordinary recipe link (just
 * its `#s=…` part, so it opens on whatever site serves the page).
 */

/** The badges an entry can carry, with the plain words shown for each. */
export const BADGES = {
  /** A trained brain (policy) drives it. */
  "drives-itself": "Drives itself",
  /** The recipe claims a result the visitor's own device can re-check (A6). Never says "verified": only a check can. */
  "check": "Score you can check",
  /** A program comes with it (open Code, then Run). */
  "program": "Comes with a program",
  /** Drive it yourself with the arrows. */
  "drive": "Drive it yourself",
  /** Made to be changed and re-shared. */
  "remix": "Remix me",
} as const;

export type Badge = keyof typeof BADGES;

export interface Offering {
  /** Short, stable id; also the preview image's file name (`public/offerings/<id>.jpg`). */
  id: string;
  title: string;
  /** One plain sentence. */
  text: string;
  /** What the preview picture shows, for screen readers. */
  alt: string;
  badges: Badge[];
  /** The recipe: a share link's `#s=…` part. */
  link: string;
  /** A policy recipe: the checked-in fixture folder under tests/fixtures/policies/ it was made from. */
  policy?: string;
  /** Not listed yet (e.g. its brain file isn't published yet: an owner step). */
  draft?: boolean;
}

export interface OfferingsFile {
  entries: Offering[];
}

const ID = /^[a-z0-9-]{1,40}$/;
const LINK = /^#s=[A-Za-z0-9_-]+$/;

/** Check the file's shape. Returns the problems found (empty when it's fine). */
export function offeringsProblems(data: unknown): string[] {
  const problems: string[] = [];
  if (typeof data !== "object" || data === null || !Array.isArray((data as OfferingsFile).entries)) return ["no entries list"];
  const seen = new Set<string>();
  for (const [i, e] of (data as OfferingsFile).entries.entries()) {
    const where = `entry ${i}${e && typeof e.id === "string" ? ` (${e.id})` : ""}`;
    if (typeof e !== "object" || e === null) {
      problems.push(`${where}: not an object`);
      continue;
    }
    if (typeof e.id !== "string" || !ID.test(e.id)) problems.push(`${where}: bad id`);
    else if (seen.has(e.id)) problems.push(`${where}: duplicate id`);
    else seen.add(e.id);
    for (const key of ["title", "text", "alt"] as const) {
      if (typeof e[key] !== "string" || e[key].trim() === "") problems.push(`${where}: missing ${key}`);
    }
    if (typeof e.link !== "string" || !LINK.test(e.link)) problems.push(`${where}: link must be a "#s=…" share link`);
    if (!Array.isArray(e.badges) || e.badges.some((b) => !(b in BADGES))) problems.push(`${where}: unknown badge`);
    if (e.policy !== undefined && typeof e.policy !== "string") problems.push(`${where}: bad policy`);
    if (e.draft !== undefined && typeof e.draft !== "boolean") problems.push(`${where}: bad draft`);
  }
  return problems;
}

/** The entries shown in the gallery (drafts are left out). */
export function listed(file: OfferingsFile): Offering[] {
  return file.entries.filter((e) => !e.draft);
}

/** The preview image's path under the site's base (e.g. "offerings/line-program.jpg"). */
export function previewPath(id: string): string {
  return `offerings/${id}.jpg`;
}

/** The plain words for a badge. */
export function badgeLabel(b: Badge): string {
  return BADGES[b];
}

/**
 * #79: the address parameter that says which Offering a page was opened
 * from, so the page can greet the visitor with what they picked instead of
 * "Remixed from …".
 */
export const OFFERING_PARAM = "offering";

/**
 * What to do next, under an opened Offering's title and sentence. It names
 * the share button by where it is, since phones show only its icon.
 */
export const OFFERING_NEXT = "Change anything you like, then use the share button at the top to share your version.";

/** The address that opens entry `e` from the gallery: `site`, then `?offering=<id>`, then its recipe. */
export function offeringUrl(site: string, e: Pick<Offering, "id" | "link">): string {
  return `${site}?${OFFERING_PARAM}=${encodeURIComponent(e.id)}${e.link}`;
}

/**
 * The listed entry an address names (`id`, from `?offering=`), only when its
 * recipe is exactly the page's link (`hash`). Anything else (no id, an
 * unknown id, a draft, a different recipe) gives null, so a hand-made address
 * can't put an Offering's title on someone else's recipe: that page gets the
 * ordinary "Remixed from …" bar.
 */
export function offeringFor(file: OfferingsFile, id: string | null, hash: string): Offering | null {
  if (!id) return null;
  return listed(file).find((e) => e.id === id && e.link === hash) ?? null;
}
