// ---------------------------------------------------------------------------
// Text normalization for job identity and location matching (pure)
// ---------------------------------------------------------------------------
// Ported from Job Radar's intelligence/normalization.py. No Node APIs, so both
// discovery (fingerprints) and matching (location fit) can use it.

const EXTRA_FOLDS: Record<string, string> = { ø: "o", æ: "ae", ß: "ss", đ: "d", ł: "l" };

/** Casefold and strip accents: "Göteborg" -> "goteborg", "Malmø" -> "malmo". */
export function foldDiacritics(value: string): string {
  return (value ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[øæßđł]/g, (ch) => EXTRA_FOLDS[ch] ?? ch);
}

export function slugify(value: string): string {
  return foldDiacritics(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Trailing legal forms only ("Data as a Service AB" keeps its "as").
const COMPANY_SUFFIX = /(?:[\s,]+(?:aktiebolag|ab|publ|\(publ\)|ag|gmbh|inc\.?|ltd\.?|llc|corp\.?|asa|as|oyj?|a\/s|sa|bv|plc))+\.?\s*$/i;

/** "Sylvan Bond AB (publ)" -> "Sylvan Bond". Falls back to the input when nothing is left. */
export function normalizeCompanyName(name: string): string {
  const stripped = (name ?? "").replace(COMPANY_SUFFIX, "").replace(/\s+/g, " ").replace(/^[\s,.-]+|[\s,.-]+$/g, "");
  return stripped || (name ?? "").trim() || "Unknown";
}

// City aliases, used only for the fingerprint (stored locations keep the
// source's spelling). Each canonical key is the slug of the local spelling.
const CITY_ALIAS_GROUPS: Record<string, string[]> = {
  goteborg: ["goteborg", "goteborgs", "gothenburg", "goeteborg", "gotheborg", "gotenburg"],
  stockholm: ["stockholm", "stockholms", "sthlm"],
  malmo: ["malmo", "malmos", "malmoe"],
  uppsala: ["uppsala", "upsala"],
  boras: ["boras", "boraas"],
  zurich: ["zurich", "zuerich", "zurigo"],
  geneva: ["geneva", "geneve", "genf", "ginevra"],
  basel: ["basel", "bale", "basle", "basilea"],
  bern: ["bern", "berne", "berna"],
  lausanne: ["lausanne", "losanna"],
  munich: ["munich", "munchen", "muenchen", "monaco di baviera"],
  cologne: ["cologne", "koln", "koeln"],
  copenhagen: ["copenhagen", "kobenhavn", "kopenhamn"],
  vienna: ["vienna", "wien"],
};
const CITY_ALIASES = new Map<string, string>(
  Object.entries(CITY_ALIAS_GROUPS).flatMap(([canon, aliases]) => aliases.map((a) => [a, canon] as [string, string]))
);
const REMOTE_LABELS = new Set(["remote", "remote job", "fully remote", "100% remote", "remote only", "distans", "distansarbete"]);
const WORKPLACE_LABELS = new Set([...REMOTE_LABELS, "hybrid", "hybridarbete", "onsite", "on-site", "on site"]);
const COUNTRY_LABELS = new Set([
  "sweden", "sverige", "se", "switzerland", "schweiz", "suisse", "svizzera", "ch",
  "germany", "deutschland", "de", "denmark", "danmark", "dk", "norway", "norge", "no",
  "finland", "suomi", "fi", "austria", "osterreich", "at", "netherlands", "nl",
  "united kingdom", "uk", "gb", "united states", "usa", "us",
]);
const ADMIN_SUFFIX = /\s+(?:kommun|stad|lan|municipality|county|city|stadt)$/;
// Split on , / | ( ) or a dash with whitespace on at least one side, so
// "Saint-Sulpice" stays one token but "UK- Hybrid" splits.
const CITY_PART_SPLIT = /\s*[,/|()]\s*|\s+[-–]\s*|\s*[-–]\s+/;

/**
 * Key that compares cities across sources: "Hybrid - Gothenburg" and
 * "Göteborgs kommun, Sverige" both become "goteborg"; a location that is only
 * a remote label becomes "remote".
 */
export function cityMatchKey(location: string | null | undefined): string {
  const folded = foldDiacritics(location ?? "").trim();
  if (!folded) return "";
  const parts = folded
    .split(CITY_PART_SPLIT)
    .map((p) => p.trim().replace(/^\.+|\.+$/g, ""))
    .filter(Boolean);
  const locParts = parts.filter((p) => !WORKPLACE_LABELS.has(p));
  if (locParts.length === 0) {
    return parts.some((p) => REMOTE_LABELS.has(p)) ? "remote" : slugify(folded);
  }
  const placeParts = locParts.filter((p) => !COUNTRY_LABELS.has(p));
  const head = (placeParts[0] ?? locParts[0] ?? "").replace(ADMIN_SUFFIX, "");
  const alias = CITY_ALIASES.get(head);
  if (alias) return alias;
  return slugify(head);
}

const GENDER_TAG = /\((?:m\/f\/d|f\/m\/d|m\/w\/d|w\/m\/d|all genders|remote|hybrid)\)/g;
const TITLE_LOCATION_SUFFIX = /\s+[-–|]\s+(?:remote|hybrid|[\p{L} .]+)$/u;

/** Title without gender tags and without a trailing "- <city>" when that city is the job's. */
export function titleCore(title: string, location?: string | null): string {
  let t = (title ?? "").toLowerCase().replace(GENDER_TAG, " ").trim();
  const suffix = TITLE_LOCATION_SUFFIX.exec(t);
  if (suffix) {
    const tail = suffix[0].replace(/^\s+[-–|]\s+/, "");
    const tailKey = cityMatchKey(tail);
    if (tail === "remote" || tail === "hybrid" || CITY_ALIASES.has(foldDiacritics(tail)) || (tailKey && tailKey === cityMatchKey(location))) {
      t = t.slice(0, suffix.index);
    }
  }
  return slugify(t);
}
