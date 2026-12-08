/**
 * Automatic Publication, Citation Metrics & Global Collaboration Map Sync
 * for Dr. Lasai Barreñada (KU Leuven · IOTA Group)
 *
 * Runs automatically as a Quarto pre-render script (via Quarto's bundled Deno
 * runtime — zero R or Python dependencies required).
 *
 * Data sources:
 *   1. Primary:  OpenAlex API (https://api.openalex.org/works + /institutions)
 *   2. Fallback: ORCID Public API (https://pub.orcid.org/v3.0/{orcid}/works)
 *   3. Offline:  Preserves existing data/publications.yml + data/collaborations-data.js
 *
 * Environment controls:
 *   - SKIP_PUB_SYNC=1   : Reuse existing local cache without network calls
 *   - FORCE_PUB_SYNC=1  : Force a fresh sync even if cache is <30 min old
 *   - OPENALEX_API_KEY  : Optional free OpenAlex API key for dedicated daily quota
 */

interface ResearcherProfile {
  name: string;
  display_name?: string;
  orcid?: string;
  aliases: string[];
}

interface SyncConfig {
  from_year: number;
  max_results: number;
  contact_email: string;
  exclude_dois: string[];
  topic_overrides: Map<string, string[]>;
}

interface RawInstitutionRef {
  id: string;
  name: string;
  country_code: string;
}

interface Publication {
  title: string;
  date: string;
  year: number;
  authors: string;
  authors_marked: string;
  journal: string;
  doi: string;
  url: string;
  oa_url: string;
  cited_by: number;
  topic: string;
  topics: string[];
  work_type: string;
  work_type_label: string;
  categories: string[];
  institutions: RawInstitutionRef[];
}

interface ProfileMetricsData {
  updated: string;
  source: string;
  pub_count: number;
  total_citations: number;
  career_citations: number;
  h_index: number;
  i10_index: number;
}

interface CollaboratorPaper {
  title: string;
  year: number;
  url: string;
  topics: string[];
}

interface CollaboratorNode {
  id: string;
  name: string;
  institutions: { name: string; papers: number }[];
  city: string;
  country: string;
  country_code: string;
  lat: number;
  lon: number;
  papers: number;
  by_topic: Record<string, number>;
  recent_papers: CollaboratorPaper[];
}

interface CollaborationData {
  updated: string;
  from_year: number;
  origin: {
    name: string;
    short_name: string;
    city: string;
    country: string;
    country_code: string;
    lat: number;
    lon: number;
  };
  total_institutions: number;
  total_countries: number;
  total_continents: number;
  continents: string[];
  available_topics: string[];
  country_papers: Record<string, number>;
  country_papers_by_topic: Record<string, Record<string, number>>;
  partners: CollaboratorNode[];
}

const PROFILE_PATH = "data/profile.yml";
const CONFIG_PATH = "data/publications_config.yml";
const MANUAL_PATH = "data/publications_manual.yml";
const OUT_PUBS_PATH = "data/publications.yml";
const OUT_METRICS_PATH = "data/profile_metrics.json";
const OUT_COLLABS_JSON_PATH = "data/collaborations.json";
const OUT_COLLABS_JS_PATH = "data/collaborations-data.js";
const OUT_VARS_PATH = "_variables.yml";

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

const PREFERRED_TOPIC_ORDER = [
  "Calibration & Validation",
  "Clinical Utility & Decision Making",
  "Ovarian Cancer & IOTA",
  "Uncertainty & Machine Learning",
  "Reproducibility & Code Sharing",
];

const COUNTRY_TO_CONTINENT: Record<string, string> = {
  // Europe
  AD:"Europe",AL:"Europe",AT:"Europe",AX:"Europe",BA:"Europe",BE:"Europe",BG:"Europe",BY:"Europe",CH:"Europe",CY:"Europe",CZ:"Europe",DE:"Europe",DK:"Europe",EE:"Europe",ES:"Europe",FI:"Europe",FO:"Europe",FR:"Europe",GB:"Europe",GG:"Europe",GI:"Europe",GR:"Europe",HR:"Europe",HU:"Europe",IE:"Europe",IM:"Europe",IS:"Europe",IT:"Europe",JE:"Europe",LI:"Europe",LT:"Europe",LU:"Europe",LV:"Europe",MC:"Europe",MD:"Europe",ME:"Europe",MK:"Europe",MT:"Europe",NL:"Europe",NO:"Europe",PL:"Europe",PT:"Europe",RO:"Europe",RS:"Europe",RU:"Europe",SE:"Europe",SI:"Europe",SJ:"Europe",SK:"Europe",SM:"Europe",UA:"Europe",VA:"Europe",XK:"Europe",
  // North America
  AG:"North America",AI:"North America",AW:"North America",BB:"North America",BL:"North America",BM:"North America",BQ:"North America",BS:"North America",BZ:"North America",CA:"North America",CR:"North America",CU:"North America",CW:"North America",DM:"North America",DO:"North America",GD:"North America",GL:"North America",GP:"North America",GT:"North America",HN:"North America",HT:"North America",JM:"North America",KN:"North America",KY:"North America",LC:"North America",MF:"North America",MQ:"North America",MS:"North America",MX:"North America",NI:"North America",PA:"North America",PM:"North America",PR:"North America",SV:"North America",SX:"North America",TC:"North America",TT:"North America",US:"North America",VC:"North America",VG:"North America",VI:"North America",
  // South America
  AR:"South America",BO:"South America",BR:"South America",CL:"South America",CO:"South America",EC:"South America",FK:"South America",GF:"South America",GY:"South America",PE:"South America",PY:"South America",SR:"South America",UY:"South America",VE:"South America",
  // Asia
  AE:"Asia",AF:"Asia",AM:"Asia",AZ:"Asia",BD:"Asia",BH:"Asia",BN:"Asia",BT:"Asia",CN:"Asia",GE:"Asia",HK:"Asia",ID:"Asia",IL:"Asia",IN:"Asia",IQ:"Asia",IR:"Asia",JO:"Asia",JP:"Asia",KG:"Asia",KH:"Asia",KP:"Asia",KR:"Asia",KW:"Asia",KZ:"Asia",LA:"Asia",LB:"Asia",LK:"Asia",MM:"Asia",MN:"Asia",MO:"Asia",MV:"Asia",MY:"Asia",NP:"Asia",OM:"Asia",PH:"Asia",PK:"Asia",PS:"Asia",QA:"Asia",SA:"Asia",SG:"Asia",SY:"Asia",TH:"Asia",TJ:"Asia",TL:"Asia",TM:"Asia",TR:"Asia",TW:"Asia",UZ:"Asia",VN:"Asia",YE:"Asia",
  // Africa
  AO:"Africa",BF:"Africa",BI:"Africa",BJ:"Africa",BW:"Africa",CD:"Africa",CF:"Africa",CG:"Africa",CI:"Africa",CM:"Africa",CV:"Africa",DJ:"Africa",DZ:"Africa",EG:"Africa",EH:"Africa",ER:"Africa",ET:"Africa",GA:"Africa",GH:"Africa",GM:"Africa",GN:"Africa",GQ:"Africa",GW:"Africa",KE:"Africa",KM:"Africa",LR:"Africa",LS:"Africa",LY:"Africa",MA:"Africa",MG:"Africa",ML:"Africa",MR:"Africa",MU:"Africa",MW:"Africa",MZ:"Africa",NA:"Africa",NE:"Africa",NG:"Africa",RE:"Africa",RW:"Africa",SC:"Africa",SD:"Africa",SH:"Africa",SL:"Africa",SN:"Africa",SO:"Africa",SS:"Africa",ST:"Africa",SZ:"Africa",TD:"Africa",TG:"Africa",TN:"Africa",TZ:"Africa",UG:"Africa",YT:"Africa",ZA:"Africa",ZM:"Africa",ZW:"Africa",
  // Oceania
  AS:"Oceania",AU:"Oceania",CK:"Oceania",FJ:"Oceania",FM:"Oceania",GU:"Oceania",KI:"Oceania",MH:"Oceania",MP:"Oceania",NC:"Oceania",NF:"Oceania",NR:"Oceania",NU:"Oceania",NZ:"Oceania",PF:"Oceania",PG:"Oceania",PN:"Oceania",PW:"Oceania",SB:"Oceania",TK:"Oceania",TO:"Oceania",TV:"Oceania",VU:"Oceania",WF:"Oceania",WS:"Oceania",
};

// ---------------------------------------------------------------------------
// Minimal zero-dependency YAML helpers
// ---------------------------------------------------------------------------

function unquoteYaml(raw: string): string {
  const s = raw.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    const inner = s.slice(1, -1);
    return s.startsWith('"')
      ? inner.replace(/\\"/g, '"').replace(/\\\\/g, "\\").replace(/\\n/g, "\n")
      : inner.replace(/''/g, "'");
  }
  return s;
}

function stripInlineComment(line: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle && line[i - 1] !== "\\") inDouble = !inDouble;
    else if (ch === "#" && !inSingle && !inDouble && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i).trimEnd();
    }
  }
  return line;
}

function parseSimpleYamlListOfObjects(text: string): Record<string, unknown>[] {
  const items: Record<string, unknown>[] = [];
  let current: Record<string, unknown> | null = null;
  let currentArrayKey: string | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = stripInlineComment(rawLine);
    const trimmed = line.trim();
    if (!trimmed || trimmed === "[]" || trimmed === "---") continue;

    const itemStart = line.match(/^- ([A-Za-z0-9_]+):\s*(.*)$/);
    if (itemStart) {
      if (current) items.push(current);
      current = {};
      currentArrayKey = null;
      const key = itemStart[1];
      const val = itemStart[2].trim();
      if (val === "" || val === "[]") {
        current[key] = [];
        currentArrayKey = val === "" ? key : null;
      } else {
        current[key] = unquoteYaml(val);
      }
      continue;
    }

    if (!current) continue;

    const nestedList = line.match(/^\s{2,}-\s+(.*)$/);
    if (nestedList && currentArrayKey) {
      (current[currentArrayKey] as string[]).push(unquoteYaml(nestedList[1]));
      continue;
    }

    const propMatch = line.match(/^\s{2}([A-Za-z0-9_]+):\s*(.*)$/);
    if (propMatch) {
      const key = propMatch[1];
      const val = propMatch[2].trim();
      if (val === "") {
        current[key] = [];
        currentArrayKey = key;
      } else if (val === "[]") {
        current[key] = [];
        currentArrayKey = null;
      } else {
        current[key] = unquoteYaml(val);
        currentArrayKey = null;
      }
    }
  }

  if (current) items.push(current);
  return items;
}

function parseSimpleYamlObject(text: string): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  let currentArrayKey: string | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = stripInlineComment(rawLine);
    const trimmed = line.trim();
    if (!trimmed || trimmed === "---") continue;

    const listMatch = line.match(/^\s+-\s+(.*)$/);
    if (listMatch && currentArrayKey) {
      (obj[currentArrayKey] as string[]).push(unquoteYaml(listMatch[1]));
      continue;
    }

    const kvMatch = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (kvMatch) {
      const key = kvMatch[1];
      const val = kvMatch[2].trim();
      if (val === "") {
        obj[key] = [];
        currentArrayKey = key;
      } else if (val === "[]") {
        obj[key] = [];
        currentArrayKey = null;
      } else if (/^\d+$/.test(val)) {
        obj[key] = Number(val);
        currentArrayKey = null;
      } else {
        obj[key] = unquoteYaml(val);
        currentArrayKey = null;
      }
    }
  }

  return obj;
}

function yamlStr(value: string): string {
  const escaped = value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, " ")
    .trim();
  return `"${escaped}"`;
}

function serializePublicationsYaml(pubs: Publication[], headerComment: string): string {
  const lines: string[] = [headerComment, ""];
  if (pubs.length === 0) {
    lines.push("[]");
    return lines.join("\n") + "\n";
  }

  for (const p of pubs) {
    lines.push(`- title: ${yamlStr(p.title)}`);
    lines.push(`  date: ${yamlStr(p.date)}`);
    lines.push(`  year: ${p.year}`);
    lines.push(`  authors: ${yamlStr(p.authors)}`);
    lines.push(`  authors_marked: ${yamlStr(p.authors_marked)}`);
    lines.push(`  journal: ${yamlStr(p.journal)}`);
    lines.push(`  doi: ${yamlStr(p.doi)}`);
    lines.push(`  url: ${yamlStr(p.url)}`);
    lines.push(`  oa_url: ${yamlStr(p.oa_url)}`);
    lines.push(`  cited_by: ${p.cited_by}`);
    lines.push(`  topic: ${yamlStr(p.topic)}`);
    lines.push("  topics:");
    for (const t of p.topics) {
      lines.push(`    - ${yamlStr(t)}`);
    }
    lines.push(`  work_type: ${yamlStr(p.work_type)}`);
    lines.push(`  work_type_label: ${yamlStr(p.work_type_label)}`);
    lines.push("  categories:");
    for (const c of p.categories) {
      lines.push(`    - ${yamlStr(c)}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Text normalization, topic classification & author formatting
// ---------------------------------------------------------------------------

function cleanUnicodePunct(str: string): string {
  return str
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2212]/g, "-")
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeText(str: string): string {
  return cleanUnicodePunct(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function titleTokens(title: string): string[] {
  const stops = new Set([
    "a", "an", "and", "for", "in", "of", "on", "or", "the", "to", "with", "using", "from", "by", "as",
  ]);
  return Array.from(new Set(normalizeText(title).split(/\s+/).filter((w) => w.length > 1 && !stops.has(w))));
}

function jaccardSim(a: string[], b: string[]): number {
  const setA = new Set(a);
  const setB = new Set(b);
  let inter = 0;
  for (const x of setA) if (setB.has(x)) inter++;
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

function overlapSim(a: string[], b: string[]): number {
  const setA = new Set(a);
  const setB = new Set(b);
  let inter = 0;
  for (const x of setA) if (setB.has(x)) inter++;
  const denom = Math.min(setA.size, setB.size);
  return denom === 0 ? 0 : inter / denom;
}

function normalizeDoi(doi?: string | null): string {
  if (!doi) return "";
  return doi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .trim()
    .toLowerCase();
}

function normalizeOrcid(orcid?: string | null): string {
  if (!orcid) return "";
  const match = orcid.match(/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i);
  return match ? match[1].toUpperCase() : "";
}

function cleanTitle(raw: string): string {
  return cleanUnicodePunct(raw)
    .replace(/<[^>]+>/g, "")
    .replace(/\s*[\u2020\u2021†‡*]+\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanJournal(raw: string): string {
  const s = cleanUnicodePunct(raw);
  if (!s) return "";
  if (/^Zenodo\s*\(/i.test(s)) return "Zenodo";
  if (/^OSF Preprints\s*\(/i.test(s)) return "OSF Preprints";
  if (/^bioRxiv\s*\(/i.test(s)) return "bioRxiv";
  if (/^medRxiv\s*\(/i.test(s)) return "medRxiv";
  if (/^arXiv/i.test(s)) return "arXiv";
  if (/^Research Square/i.test(s)) return "Research Square";
  if (/^BMJ open$/i.test(s)) return "BMJ Open";
  if (/^BMJ medicine$/i.test(s)) return "BMJ Medicine";
  const dupMatch = s.match(/^(.+?)\s*\((.+?)\)$/);
  if (dupMatch && dupMatch[1].trim().toLowerCase() === dupMatch[2].trim().toLowerCase()) {
    return dupMatch[1].trim();
  }
  return s;
}

function isPreprintVenue(journal: string, doi: string): boolean {
  const j = journal.toLowerCase();
  const d = doi.toLowerCase();
  return (
    /\b(arxiv|biorxiv|medrxiv|osf preprints|research square|zenodo|preprint|ssrn)\b/.test(j) ||
    /^10\.48550\/arxiv/.test(d) ||
    /^10\.1101\//.test(d) ||
    /^10\.64898\//.test(d) ||
    /^10\.21203\/rs\./.test(d) ||
    /^10\.5281\/zenodo\./.test(d)
  );
}

function formatWorkTypeLabel(workType: string): string {
  const wt = workType.toLowerCase();
  if (wt === "preprint") return "Preprint";
  if (wt === "review") return "Review";
  if (wt === "book-chapter" || wt === "book_chapter") return "Book Chapter";
  return "Journal Article";
}

function isNoiseWork(title: string, workType: string, journal = ""): boolean {
  const t = title.toLowerCase().trim();
  const j = journal.toLowerCase().trim();
  if (!t || t.length < 8) return true;
  if (
    [
      "erratum",
      "paratext",
      "retraction",
      "dataset",
      "grant",
      "software",
      "peer-review",
      "other",
      "conference-abstract",
    ].includes(workType.toLowerCase())
  ) {
    return true;
  }
  if (j.includes("ku leuven rdr")) return true;
  const noisePrefixes = [
    "replication data for:",
    "replication data:",
    "authors' response",
    "author response",
    "correction to:",
    "correction:",
    "author correction",
    "publisher correction",
    "erratum",
    "corrigendum",
    "retraction",
    "reply to ",
    "response to ",
    "comment on ",
    "re: ",
    "acknowledgement of reviewers",
    "acknowledgment of reviewers",
  ];
  return noisePrefixes.some((p) => t.startsWith(p));
}

function isHomeInstitution(shortId: string, name: string): boolean {
  if (["I99464096", "I2800231306"].includes(shortId)) return true;
  const n = normalizeText(name);
  return /\b(ku leuven|katholieke universiteit leuven|university hospitals leuven|uz leuven)\b/.test(n);
}

function classifyTopics(title: string, journal: string, openAlexTopic = ""): string[] {
  const hay = normalizeText(`${title} ${journal} ${openAlexTopic}`);
  const topics: string[] = [];

  if (
    /\b(calibration|external validation|performance measures|random effects|clustered|independent evaluation|tripod|validating|validation study)\b/.test(
      hay,
    )
  ) {
    topics.push("Calibration & Validation");
  }

  if (
    /\b(net benefit|decision curve|clinical utility|continuous endpoints|decision making|clinical decisions|cost based|variable selection|nbvarsel|smooth net benefit|optimizing for the decision)\b/.test(
      hay,
    )
  ) {
    topics.push("Clinical Utility & Decision Making");
  }

  if (
    /\b(ovarian|adnex|adnex2|adnexal|iota|rmi|gynecolog|gynaecolog|pelvic|ultrasound|sonographic|perineum|obstetric)\b/.test(
      hay,
    )
  ) {
    topics.push("Ovarian Cancer & IOTA");
  }

  if (
    /\b(overfitting|random forest|uncertainty|individual|personalized|privileged information|machine learning|artificial intelligence|predictive ai|covid|industrial turnover|logistic regression|probability estimation)\b/.test(
      hay,
    )
  ) {
    topics.push("Uncertainty & Machine Learning");
  }

  if (
    /\b(code sharing|reproducible|reproducibility|tripod code|data privacy|intellectual property|open science)\b/.test(
      hay,
    )
  ) {
    topics.push("Reproducibility & Code Sharing");
  }

  if (topics.length === 0) {
    topics.push("Calibration & Validation");
  }

  const ordered = PREFERRED_TOPIC_ORDER.filter((t) => topics.includes(t));
  return ordered.slice(0, 2);
}

function normalizeAuthorCase(name: string): string {
  const cleaned = cleanUnicodePunct(name).replace(
    /\b(\p{Lu})(\p{Lu}{2,})\b/gu,
    (_m, first: string, rest: string) => first + rest.toLowerCase(),
  );
  return cleaned.replace(/(?<=\p{L}{2}')(\p{Ll})/gu, (ch) => ch.toUpperCase());
}

function matchResearcher(
  authorName: string,
  authorOrcid: string,
  profiles: ResearcherProfile[],
): ResearcherProfile | undefined {
  const normOrcid = normalizeOrcid(authorOrcid);
  if (normOrcid) {
    const byOrcid = profiles.find((m) => normalizeOrcid(m.orcid) === normOrcid);
    if (byOrcid) return byOrcid;
  }
  const normName = normalizeText(authorName);
  if (!normName) return undefined;
  if (/barre[n]ada/.test(normName)) return profiles[0];
  return profiles.find((m) =>
    [m.name, ...m.aliases].some((alias) => normalizeText(alias) === normName),
  );
}

function formatAuthorsDisplay(
  authorEntries: { name: string; orcid: string }[],
  profiles: ResearcherProfile[],
): { plain: string; marked: string; hasSelf: boolean } {
  let hasSelf = false;
  const annotated = authorEntries.map((a) => {
    const member = matchResearcher(a.name, a.orcid, profiles);
    if (member) hasSelf = true;
    return {
      display: member ? member.name : normalizeAuthorCase(a.name),
      isMember: Boolean(member),
    };
  });

  const renderEntry = (e: { display: string; isMember: boolean }, withMarks: boolean) =>
    withMarks && e.isMember ? `[[${e.display}]]` : e.display;

  if (annotated.length <= 12) {
    return {
      plain: annotated.map((e) => renderEntry(e, false)).join(", "),
      marked: annotated.map((e) => renderEntry(e, true)).join(", "),
      hasSelf,
    };
  }

  const keepIndices = new Set<number>([0, 1, 2, 3, annotated.length - 1]);
  annotated.forEach((e, idx) => {
    if (e.isMember) keepIndices.add(idx);
  });
  const sorted = Array.from(keepIndices).sort((a, b) => a - b);
  const plainParts: string[] = [];
  const markedParts: string[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const idx = sorted[i];
    if (i > 0 && idx > sorted[i - 1] + 1) {
      plainParts.push("…");
      markedParts.push("…");
    }
    plainParts.push(renderEntry(annotated[idx], false));
    markedParts.push(renderEntry(annotated[idx], true));
  }

  return {
    plain: plainParts.join(", "),
    marked: markedParts.join(", "),
    hasSelf,
  };
}

// ---------------------------------------------------------------------------
// Network fetch helpers (OpenAlex + ORCID fallback)
// ---------------------------------------------------------------------------

class NonRetryableHttpError extends Error {}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry(
  url: string,
  headers: Record<string, string>,
  label: string,
  { retries = 3, baseDelayMs = 4000, timeoutMs = 20000 } = {},
): Promise<Record<string, unknown>> {
  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(url, { headers, signal: controller.signal });
      if (resp.ok) return (await resp.json()) as Record<string, unknown>;
      const status = resp.status;
      if (!(status === 408 || status === 429 || status >= 500)) {
        throw new NonRetryableHttpError(`${label} HTTP ${status}`);
      }
      lastErr = new Error(`${label} HTTP ${status}`);
      if (attempt === retries) throw lastErr;
      const retryAfterSec = Number(resp.headers.get("retry-after"));
      const delayMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.min(retryAfterSec * 1000, 30000)
          : baseDelayMs * Math.pow(2, attempt - 1);
      console.warn(
        `[sync-publications] ${label} HTTP ${status} (attempt ${attempt}/${retries}); retrying in ${Math.round(delayMs / 1000)}s...`,
      );
      await sleep(delayMs);
    } catch (err) {
      if (err instanceof NonRetryableHttpError || attempt === retries) throw err;
      lastErr = err;
      const delayMs = baseDelayMs * Math.pow(2, attempt - 1);
      console.warn(
        `[sync-publications] ${label} failed (${String(err)}, attempt ${attempt}/${retries}); retrying...`,
      );
      await sleep(delayMs);
    } finally {
      clearTimeout(timeoutId);
    }
  }
  throw lastErr ?? new Error(`${label} failed`);
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await Deno.stat(path);
    return true;
  } catch {
    return false;
  }
}

async function isCacheFresh(path: string): Promise<boolean> {
  try {
    const info = await Deno.stat(path);
    if (!info.mtime) return false;
    return Date.now() - info.mtime.getTime() < CACHE_TTL_MS;
  } catch {
    return false;
  }
}

async function loadOpenAlexApiKey(): Promise<string> {
  const fromEnv = Deno.env.get("OPENALEX_API_KEY")?.trim();
  if (fromEnv) return fromEnv;
  for (const envFile of [".env", ".env.local"]) {
    if (!(await fileExists(envFile))) continue;
    try {
      const content = await Deno.readTextFile(envFile);
      for (const line of content.split(/\r?\n/)) {
        const m = line.match(/^\s*OPENALEX_API_KEY\s*=\s*(.+?)\s*$/);
        if (m) return unquoteYaml(m[1]);
      }
    } catch {
      // ignore
    }
  }
  return "";
}

function calculateHIndex(citationCounts: number[]): number {
  const sorted = [...citationCounts]
    .map((n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0))
    .sort((a, b) => b - a);
  let h = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i] >= i + 1) h = i + 1;
    else break;
  }
  return h;
}

async function fetchInstitutionGeos(
  ids: string[],
  apiKey: string,
  contactEmail: string,
  userAgent: string,
): Promise<
  Map<string, { name: string; city: string; country: string; country_code: string; lat: number; lon: number }>
> {
  const result = new Map<
    string,
    { name: string; city: string; country: string; country_code: string; lat: number; lon: number }
  >();
  if (ids.length === 0) return result;

  for (let i = 0; i < ids.length; i += 45) {
    const chunk = ids.slice(i, i + 45);
    const params = new URLSearchParams({
      filter: `openalex:${chunk.join("|")}`,
      "per-page": "50",
      select: "id,display_name,country_code,geo",
    });
    if (apiKey) params.set("api_key", apiKey);
    if (contactEmail) params.set("mailto", contactEmail);

    const data = await fetchJsonWithRetry(
      `https://api.openalex.org/institutions?${params.toString()}`,
      { "User-Agent": userAgent, Accept: "application/json" },
      `OpenAlex institutions batch ${Math.floor(i / 45) + 1}`,
    );
    const rows = Array.isArray(data.results) ? data.results : [];
    for (const raw of rows) {
      const row = raw as Record<string, unknown>;
      const shortId = String(row.id ?? "").replace(/^https?:\/\/openalex\.org\//i, "");
      const geo = (row.geo ?? {}) as Record<string, unknown>;
      const lat = Number(geo.latitude);
      const lon = Number(geo.longitude);
      if (!shortId || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      result.set(shortId, {
        name: String(row.display_name ?? ""),
        city: String(geo.city ?? ""),
        country: String(geo.country ?? ""),
        country_code: String(row.country_code ?? geo.country_code ?? ""),
        lat,
        lon,
      });
    }
  }
  return result;
}

async function fetchFromOpenAlex(
  profiles: ResearcherProfile[],
  config: SyncConfig,
  apiKey: string,
  userAgent: string,
): Promise<{
  pubs: Publication[];
  authorStats: { cited_by_count: number; h_index: number; i10_index: number } | null;
}> {
  const orcids = profiles.map((m) => normalizeOrcid(m.orcid)).filter(Boolean);
  if (orcids.length === 0) return { pubs: [], authorStats: null };

  // 1. Fetch author summary metrics
  let authorStats: { cited_by_count: number; h_index: number; i10_index: number } | null = null;
  try {
    const aParams = new URLSearchParams({
      filter: `orcid:${orcids.join("|")}`,
      select: "id,orcid,display_name,works_count,cited_by_count,summary_stats",
    });
    if (apiKey) aParams.set("api_key", apiKey);
    if (config.contact_email) aParams.set("mailto", config.contact_email);
    const aData = await fetchJsonWithRetry(
      `https://api.openalex.org/authors?${aParams.toString()}`,
      { "User-Agent": userAgent, Accept: "application/json" },
      "OpenAlex author metrics",
    );
    const first = Array.isArray(aData.results) ? (aData.results[0] as Record<string, unknown>) : null;
    if (first) {
      const ss = (first.summary_stats ?? {}) as Record<string, unknown>;
      authorStats = {
        cited_by_count: Number(first.cited_by_count ?? 0),
        h_index: Number(ss.h_index ?? 0),
        i10_index: Number(ss.i10_index ?? 0),
      };
    }
  } catch (err) {
    console.warn(`[sync-publications] Author metrics fetch warning: ${String(err)}`);
  }

  // 2. Fetch works
  const filter = [
    `author.orcid:${orcids.join("|")}`,
    `from_publication_date:${config.from_year}-01-01`,
    "type:article|review|preprint|book-chapter",
    "is_retracted:false",
  ].join(",");

  const select = [
    "id",
    "doi",
    "title",
    "publication_year",
    "publication_date",
    "type",
    "cited_by_count",
    "primary_location",
    "open_access",
    "authorships",
    "primary_topic",
  ].join(",");

  const perPage = Math.min(100, config.max_results);
  const maxPages = Math.ceil(config.max_results / perPage);
  const rawWorks: Record<string, unknown>[] = [];

  for (let page = 1; page <= maxPages; page++) {
    const params = new URLSearchParams({
      filter,
      sort: "publication_date:desc",
      "per-page": String(perPage),
      page: String(page),
      select,
    });
    if (apiKey) params.set("api_key", apiKey);
    if (config.contact_email) params.set("mailto", config.contact_email);

    const data = await fetchJsonWithRetry(
      `https://api.openalex.org/works?${params.toString()}`,
      { "User-Agent": userAgent, Accept: "application/json" },
      `OpenAlex works page ${page}`,
    );
    const results = Array.isArray(data.results) ? data.results : [];
    rawWorks.push(...results);
    const totalCount = Number((data.meta as Record<string, unknown> | undefined)?.count ?? results.length);
    if (results.length < perPage || rawWorks.length >= totalCount || rawWorks.length >= config.max_results) {
      break;
    }
  }

  const pubs: Publication[] = [];
  for (const w of rawWorks) {
    const title = cleanTitle(String(w.title ?? ""));
    let workType = String(w.type ?? "article").toLowerCase();

    const primaryLoc = (w.primary_location ?? {}) as Record<string, unknown>;
    const source = (primaryLoc.source ?? {}) as Record<string, unknown>;
    const rawJournal = String(source.display_name ?? primaryLoc.raw_source_name ?? "");
    const journal = cleanJournal(rawJournal);
    const doi = normalizeDoi(w.doi as string | null);

    if (isNoiseWork(title, workType, journal)) continue;

    if (workType !== "preprint" && isPreprintVenue(journal, doi)) {
      workType = "preprint";
    }

    const year = Number(w.publication_year ?? 0);
    if (!year || year < config.from_year) continue;
    const date = String(w.publication_date ?? `${year}-01-01`);

    const oa = (w.open_access ?? {}) as Record<string, unknown>;
    const oaUrl = String(oa.oa_url ?? "");
    const landingUrl = String(primaryLoc.landing_page_url ?? "");
    const url = doi ? `https://doi.org/${doi}` : landingUrl || oaUrl;

    const authorships = Array.isArray(w.authorships) ? w.authorships : [];
    const authorEntries = authorships
      .map((a: Record<string, unknown>) => {
        const author = (a.author ?? {}) as Record<string, unknown>;
        return {
          name: String(author.display_name ?? a.raw_author_name ?? "").trim(),
          orcid: String(author.orcid ?? ""),
        };
      })
      .filter((a) => a.name.length > 0);

    const { plain, marked, hasSelf } = formatAuthorsDisplay(authorEntries, profiles);
    if (!hasSelf) continue;

    // Extract unique external collaborating institutions on this work
    const instSeen = new Set<string>();
    const institutions: RawInstitutionRef[] = [];
    for (const a of authorships) {
      const insts = Array.isArray((a as Record<string, unknown>).institutions)
        ? ((a as Record<string, unknown>).institutions as Record<string, unknown>[])
        : [];
      for (const inst of insts) {
        const shortId = String(inst.id ?? "").replace(/^https?:\/\/openalex\.org\//i, "");
        const instName = String(inst.display_name ?? "").trim();
        const cc = String(inst.country_code ?? "").trim().toUpperCase();
        if (!shortId || !instName || isHomeInstitution(shortId, instName)) continue;
        if (instSeen.has(shortId)) continue;
        instSeen.add(shortId);
        institutions.push({ id: shortId, name: instName, country_code: cc });
      }
    }

    const primaryTopic = ((w.primary_topic ?? {}) as Record<string, unknown>).display_name;
    const topics =
      (doi && config.topic_overrides.get(doi)) ||
      classifyTopics(title, journal, String(primaryTopic ?? ""));
    const workTypeLabel = formatWorkTypeLabel(workType);

    pubs.push({
      title,
      date,
      year,
      authors: plain,
      authors_marked: marked,
      journal: journal || (workType === "preprint" ? "Preprint" : "Journal article"),
      doi,
      url,
      oa_url: oaUrl,
      cited_by: Number(w.cited_by_count ?? 0),
      topic: topics[0],
      topics,
      work_type: workType,
      work_type_label: workTypeLabel,
      categories: [...topics, workTypeLabel],
      institutions,
    });
  }

  return { pubs, authorStats };
}

async function fetchFromOrcidFallback(
  profiles: ResearcherProfile[],
  config: SyncConfig,
): Promise<Publication[]> {
  const byKey = new Map<string, Publication>();
  for (const member of profiles) {
    const orcid = normalizeOrcid(member.orcid);
    if (!orcid) continue;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    try {
      const resp = await fetch(`https://pub.orcid.org/v3.0/${orcid}/works`, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      if (!resp.ok) continue;
      const data = await resp.json();
      const groups = Array.isArray(data.group) ? data.group : [];
      for (const grp of groups) {
        const summaries = Array.isArray(grp["work-summary"]) ? grp["work-summary"] : [];
        const s = summaries[0];
        if (!s) continue;
        const title = cleanTitle(String(s.title?.title?.value ?? ""));
        const rawType = String(s.type ?? "journal-article").toLowerCase();
        const journal = cleanJournal(String(s["journal-title"]?.value ?? "Journal article"));
        if (isNoiseWork(title, rawType, journal)) continue;

        const pubDate = s["publication-date"] ?? {};
        const year = Number(pubDate.year?.value ?? 0);
        if (!year || year < config.from_year) continue;
        const month = String(pubDate.month?.value ?? "01").padStart(2, "0");
        const day = String(pubDate.day?.value ?? "01").padStart(2, "0");
        const date = `${year}-${month}-${day}`;

        const extIds = Array.isArray(grp["external-ids"]?.["external-id"])
          ? grp["external-ids"]["external-id"]
          : [];
        const doiObj = extIds.find(
          (id: Record<string, unknown>) => String(id["external-id-type"]).toLowerCase() === "doi",
        );
        const doi = normalizeDoi(doiObj?.["external-id-value"] ?? "");
        const url = doi ? `https://doi.org/${doi}` : String(s.url?.value ?? "");
        const workType =
          rawType.includes("preprint") || isPreprintVenue(journal, doi)
            ? "preprint"
            : rawType.includes("book-chapter")
              ? "book-chapter"
              : "article";
        const workTypeLabel = formatWorkTypeLabel(workType);
        const key = doi || normalizeText(title);
        if (!byKey.has(key)) {
          const topics = classifyTopics(title, journal);
          byKey.set(key, {
            title,
            date,
            year,
            authors: member.name,
            authors_marked: `[[${member.name}]]`,
            journal,
            doi,
            url,
            oa_url: "",
            cited_by: 0,
            topic: topics[0],
            topics,
            work_type: workType,
            work_type_label: workTypeLabel,
            categories: [...topics, workTypeLabel],
            institutions: [],
          });
        }
      }
    } finally {
      clearTimeout(timeoutId);
    }
  }
  return Array.from(byKey.values());
}

// ---------------------------------------------------------------------------
// Merge & deduplicate publications (preserving institutions from merged records)
// ---------------------------------------------------------------------------

function scoreQuality(p: Publication): number {
  let score = 0;
  if (p.work_type !== "preprint") score += 20;
  else if (/^(medrxiv|arxiv|biorxiv|research square)$/i.test(p.journal)) score += 6;
  else score += 2;
  if (p.doi) score += 4;
  if (p.journal && p.journal !== "Preprint" && p.journal !== "Journal article" && p.journal !== "Zenodo") {
    score += 4;
  }
  if (p.oa_url) score += 1;
  if (p.institutions.length > 0) score += 1;
  return score;
}

function mergeInstitutions(a: RawInstitutionRef[], b: RawInstitutionRef[]): RawInstitutionRef[] {
  const byId = new Map<string, RawInstitutionRef>();
  for (const inst of [...a, ...b]) {
    if (!byId.has(inst.id)) byId.set(inst.id, inst);
  }
  return Array.from(byId.values());
}

function mergeAndDeduplicate(
  fetched: Publication[],
  manualRaw: Record<string, unknown>[],
  profiles: ResearcherProfile[],
  config: SyncConfig,
): Publication[] {
  const excludedDois = new Set(config.exclude_dois.map((d) => normalizeDoi(d)).filter(Boolean));

  const manualPubs: Publication[] = manualRaw
    .map((m) => {
      const title = cleanTitle(String(m.title ?? ""));
      const year = Number(m.year ?? 0);
      const date = String(m.date ?? `${year}-01-01`);
      const doi = normalizeDoi(String(m.doi ?? ""));
      const journal = cleanJournal(String(m.journal ?? ""));
      const authorsRaw = String(m.authors ?? "");
      const authorList = authorsRaw
        .split(/\s*,\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
      const { plain, marked } = formatAuthorsDisplay(
        authorList.map((name) => ({ name, orcid: "" })),
        profiles,
      );
      const manualTopics = Array.isArray(m.topics)
        ? (m.topics as string[])
        : String(m.topic ?? "").trim()
          ? [String(m.topic).trim()]
          : classifyTopics(title, journal);
      const workType = String(m.work_type ?? "article").toLowerCase();
      const workTypeLabel = formatWorkTypeLabel(workType);
      return {
        title,
        date,
        year,
        authors: plain,
        authors_marked: marked,
        journal: journal || "Journal article",
        doi,
        url: String(m.url ?? (doi ? `https://doi.org/${doi}` : "")),
        oa_url: String(m.oa_url ?? ""),
        cited_by: Number(m.cited_by ?? 0),
        topic: manualTopics[0],
        topics: manualTopics,
        work_type: workType,
        work_type_label: workTypeLabel,
        categories: [...manualTopics, workTypeLabel],
        institutions: [],
      };
    })
    .filter((p) => p.title.length > 0 && p.year >= config.from_year);

  const kept: { pub: Publication; normTitle: string; tokens: string[] }[] = [];

  for (const pub of [...manualPubs, ...fetched]) {
    if (pub.doi && excludedDois.has(pub.doi)) continue;
    if (pub.doi && config.topic_overrides.has(pub.doi)) {
      const overrideTopics = config.topic_overrides.get(pub.doi)!;
      if (overrideTopics.length > 0) {
        pub.topics = overrideTopics;
        pub.topic = overrideTopics[0];
        pub.categories = [...overrideTopics, pub.work_type_label];
      }
    }

    const norm = normalizeText(pub.title);
    const toks = titleTokens(pub.title);

    let matchIdx = -1;
    for (let i = 0; i < kept.length; i++) {
      const ex = kept[i];
      if (pub.doi && ex.pub.doi && pub.doi === ex.pub.doi) {
        matchIdx = i;
        break;
      }
      if (norm === ex.normTitle) {
        matchIdx = i;
        break;
      }
      const sim = jaccardSim(toks, ex.tokens);
      const ovl = overlapSim(toks, ex.tokens);
      const eitherPreprint = pub.work_type === "preprint" || ex.pub.work_type === "preprint";
      if ((eitherPreprint && (sim >= 0.45 || ovl >= 0.65)) || sim >= 0.85) {
        matchIdx = i;
        break;
      }
    }

    if (matchIdx === -1) {
      kept.push({ pub, normTitle: norm, tokens: toks });
    } else {
      const ex = kept[matchIdx].pub;
      const maxCites = Math.max(pub.cited_by, ex.cited_by);
      const combinedInsts = mergeInstitutions(pub.institutions, ex.institutions);
      if (scoreQuality(pub) > scoreQuality(ex)) {
        pub.cited_by = maxCites;
        pub.institutions = combinedInsts;
        if (!pub.oa_url && ex.oa_url) pub.oa_url = ex.oa_url;
        kept[matchIdx] = { pub, normTitle: norm, tokens: toks };
      } else {
        ex.cited_by = maxCites;
        ex.institutions = combinedInsts;
        if (!ex.oa_url && pub.oa_url) ex.oa_url = pub.oa_url;
      }
    }
  }

  return kept
    .map((k) => k.pub)
    .sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year;
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.cited_by - a.cited_by;
    });
}

// ---------------------------------------------------------------------------
// Build Global Collaboration Map Data (origin = KU Leuven, Leuven, Belgium)
// ---------------------------------------------------------------------------

async function buildCollaborationData(
  pubs: Publication[],
  config: SyncConfig,
  apiKey: string,
  userAgent: string,
  earliestYear: number,
): Promise<CollaborationData | null> {
  const instMap = new Map<
    string,
    {
      name: string;
      country_code: string;
      workIds: Set<string>;
      byTopicWorks: Map<string, Set<string>>;
      papers: CollaboratorPaper[];
    }
  >();

  const allCountries = new Set<string>();
  const countryWorks = new Map<string, Set<string>>();
  const countryTopicWorks = new Map<string, Map<string, Set<string>>>();

  const addNested = (outer: Map<string, Map<string, Set<string>>>, k1: string, k2: string, val: string) => {
    let m = outer.get(k1);
    if (!m) {
      m = new Map();
      outer.set(k1, m);
    }
    let s = m.get(k2);
    if (!s) {
      s = new Set();
      m.set(k2, s);
    }
    s.add(val);
  };

  for (const pub of pubs) {
    const workKey = pub.doi || normalizeText(pub.title);
    const seenCountries = new Set<string>();
    for (const inst of pub.institutions) {
      const cc = inst.country_code;
      if (cc && !seenCountries.has(cc)) {
        seenCountries.add(cc);
        allCountries.add(cc);
        let cw = countryWorks.get(cc);
        if (!cw) {
          cw = new Set();
          countryWorks.set(cc, cw);
        }
        cw.add(workKey);
        for (const t of pub.topics) addNested(countryTopicWorks, t, cc, workKey);
      }

      const entry = instMap.get(inst.id) ?? {
        name: inst.name,
        country_code: cc,
        workIds: new Set<string>(),
        byTopicWorks: new Map<string, Set<string>>(),
        papers: [],
      };
      entry.workIds.add(workKey);
      for (const t of pub.topics) {
        let ts = entry.byTopicWorks.get(t);
        if (!ts) {
          ts = new Set();
          entry.byTopicWorks.set(t, ts);
        }
        ts.add(workKey);
      }
      if (entry.papers.length < 8 && !entry.papers.some((p) => p.title === pub.title)) {
        entry.papers.push({ title: pub.title, year: pub.year, url: pub.url, topics: pub.topics });
      }
      instMap.set(inst.id, entry);
    }
  }

  if (instMap.size === 0) return null;

  const ranked = Array.from(instMap.entries()).sort((a, b) => b[1].workIds.size - a[1].workIds.size);
  const selectedIds = new Set<string>();
  for (const [id] of ranked) {
    if (selectedIds.size >= 85) break;
    selectedIds.add(id);
  }
  const seenC = new Set<string>();
  for (const [id, info] of ranked) {
    if (!info.country_code || seenC.has(info.country_code)) continue;
    seenC.add(info.country_code);
    selectedIds.add(id);
  }

  const candidateIds = Array.from(selectedIds);
  const geoMap = await fetchInstitutionGeos(candidateIds, apiKey, config.contact_email, userAgent);

  // Origin hub: KU Leuven (Leuven, Belgium)
  const originLat = 50.8798;
  const originLon = 4.7005;

  const hubs = new Map<
    string,
    {
      city: string;
      country: string;
      country_code: string;
      lat: number;
      lon: number;
      workIds: Set<string>;
      byTopicWorks: Map<string, Set<string>>;
      institutions: { name: string; papers: number }[];
      recentPapers: Map<string, CollaboratorPaper>;
    }
  >();

  for (const id of candidateIds) {
    const info = instMap.get(id);
    const geo = geoMap.get(id);
    if (!info || !geo) continue;

    // Skip co-located Leuven institutions (< ~8 km from KU Leuven)
    if (Math.abs(geo.lat - originLat) < 0.06 && Math.abs(geo.lon - originLon) < 0.08) continue;

    const cityLabel = geo.city || geo.name || info.name;
    const cc = (geo.country_code || info.country_code).toUpperCase();
    const hubKey = `${normalizeText(cityLabel)}::${cc}`;

    let hub = hubs.get(hubKey);
    if (!hub) {
      hub = {
        city: cityLabel,
        country: geo.country || cc,
        country_code: cc,
        lat: Number(geo.lat.toFixed(4)),
        lon: Number(geo.lon.toFixed(4)),
        workIds: new Set<string>(),
        byTopicWorks: new Map<string, Set<string>>(),
        institutions: [],
        recentPapers: new Map<string, CollaboratorPaper>(),
      };
      hubs.set(hubKey, hub);
    }

    for (const wk of info.workIds) hub.workIds.add(wk);
    for (const [t, set] of info.byTopicWorks.entries()) {
      let hs = hub.byTopicWorks.get(t);
      if (!hs) {
        hs = new Set();
        hub.byTopicWorks.set(t, hs);
      }
      for (const wk of set) hs.add(wk);
    }
    hub.institutions.push({ name: geo.name || info.name, papers: info.workIds.size });
    for (const p of info.papers) {
      if (!hub.recentPapers.has(p.title)) hub.recentPapers.set(p.title, p);
    }
  }

  const partners: CollaboratorNode[] = Array.from(hubs.entries())
    .map(([hubKey, hub]) => {
      hub.institutions.sort((a, b) => b.papers - a.papers);
      const topPapers = Array.from(hub.recentPapers.values())
        .sort((a, b) => b.year - a.year)
        .slice(0, 6);
      const by_topic: Record<string, number> = {};
      for (const [t, set] of hub.byTopicWorks.entries()) by_topic[t] = set.size;
      return {
        id: hubKey,
        name: hub.institutions[0].name,
        institutions: hub.institutions.slice(0, 4),
        city: hub.city,
        country: hub.country,
        country_code: hub.country_code,
        lat: hub.lat,
        lon: hub.lon,
        papers: hub.workIds.size,
        by_topic,
        recent_papers: topPapers,
      };
    })
    .sort((a, b) => b.papers - a.papers);

  const continentsSet = new Set<string>();
  for (const cc of allCountries) {
    const cont = COUNTRY_TO_CONTINENT[cc.toUpperCase()];
    if (cont) continentsSet.add(cont);
  }
  const continents = Array.from(continentsSet).sort();

  const country_papers: Record<string, number> = {};
  for (const [cc, set] of countryWorks.entries()) country_papers[cc] = set.size;

  const country_papers_by_topic: Record<string, Record<string, number>> = {};
  for (const [t, cmap] of countryTopicWorks.entries()) {
    const rec: Record<string, number> = {};
    for (const [cc, set] of cmap.entries()) rec[cc] = set.size;
    country_papers_by_topic[t] = rec;
  }

  const available_topics = Array.from(countryTopicWorks.keys()).sort((a, b) => {
    const ia = PREFERRED_TOPIC_ORDER.indexOf(a);
    const ib = PREFERRED_TOPIC_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  return {
    updated: new Date().toISOString().slice(0, 10),
    from_year: earliestYear,
    origin: {
      name: "KU Leuven · Department of Development and Regeneration",
      short_name: "Leuven",
      city: "Leuven",
      country: "Belgium",
      country_code: "BE",
      lat: originLat,
      lon: originLon,
    },
    total_institutions: instMap.size,
    total_countries: allCountries.size,
    total_continents: continents.length,
    continents,
    available_topics,
    country_papers,
    country_papers_by_topic,
    partners,
  };
}

// ---------------------------------------------------------------------------
// Update _variables.yml (preserving last_updated)
// ---------------------------------------------------------------------------

async function updateVariablesFile(vars: Record<string, string | number>): Promise<void> {
  let existingLastUpdated = "";
  if (await fileExists(OUT_VARS_PATH)) {
    const raw = await Deno.readTextFile(OUT_VARS_PATH);
    const m = raw.match(/^last_updated:\s*(.+)$/m);
    if (m) existingLastUpdated = unquoteYaml(m[1]);
  }
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const now = new Date();
  const fallbackUpdated = `${monthNames[now.getMonth()]} ${now.getFullYear()}`;
  const lastUpdated = existingLastUpdated || fallbackUpdated;

  const lines = [
    `last_updated: ${yamlStr(lastUpdated)}`,
    `pub_count: ${vars.pub_count}`,
    `total_citations: ${vars.total_citations}`,
    `career_citations: ${vars.career_citations}`,
    `h_index: ${vars.h_index}`,
    `from_year: ${vars.from_year}`,
    `collab_institutions: ${vars.collab_institutions}`,
    `collab_countries: ${vars.collab_countries}`,
    `collab_continents: ${vars.collab_continents}`,
    `last_synced: ${yamlStr(String(vars.last_synced))}`,
    `sync_source: ${yamlStr(String(vars.sync_source))}`,
    "",
  ];
  await Deno.writeTextFile(OUT_VARS_PATH, lines.join("\n"));
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

async function main() {
  const skip = Deno.env.get("SKIP_PUB_SYNC") === "1";
  const force = Deno.env.get("FORCE_PUB_SYNC") === "1";
  const isCi =
    Deno.env.get("CI") === "true" ||
    Boolean(Deno.env.get("GITHUB_ACTIONS")) ||
    Boolean(Deno.env.get("GITLAB_CI"));

  const hasCache =
    (await fileExists(OUT_PUBS_PATH)) &&
    (await fileExists(OUT_COLLABS_JS_PATH)) &&
    (await fileExists(OUT_METRICS_PATH));

  if (skip && hasCache) {
    console.log("[sync-publications] SKIP_PUB_SYNC=1 — using cached publications & collaborations.");
    return;
  }

  if (!isCi && !force && hasCache && (await isCacheFresh(OUT_PUBS_PATH))) {
    console.log(
      "[sync-publications] Local cache is <30 min old — skipping API call (set FORCE_PUB_SYNC=1 to refresh).",
    );
    return;
  }

  const profileRaw = parseSimpleYamlListOfObjects(await Deno.readTextFile(PROFILE_PATH));
  const profiles: ResearcherProfile[] = profileRaw
    .map((row) => ({
      name: String(row.name ?? ""),
      display_name: String(row.display_name ?? row.name ?? ""),
      orcid: String(row.orcid ?? ""),
      aliases: Array.isArray(row.aliases) ? (row.aliases as string[]) : [],
    }))
    .filter((m) => m.name.length > 0);

  const cfgRaw = parseSimpleYamlObject(await Deno.readTextFile(CONFIG_PATH));
  const rawOverrides = Array.isArray(cfgRaw.topic_overrides)
    ? (cfgRaw.topic_overrides as string[])
    : [];
  const topicOverrides = new Map<string, string[]>();
  for (const line of rawOverrides) {
    const parts = String(line).split("|");
    if (parts.length < 2) continue;
    const doiKey = normalizeDoi(parts[0]);
    const topicsList = parts
      .slice(1)
      .join("|")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (doiKey && topicsList.length > 0) topicOverrides.set(doiKey, topicsList);
  }

  const config: SyncConfig = {
    from_year: Number(cfgRaw.from_year ?? 2021),
    max_results: Number(cfgRaw.max_results ?? 250),
    contact_email: String(cfgRaw.contact_email ?? ""),
    exclude_dois: Array.isArray(cfgRaw.exclude_dois) ? (cfgRaw.exclude_dois as string[]) : [],
    topic_overrides: topicOverrides,
  };

  const manualRaw = (await fileExists(MANUAL_PATH))
    ? parseSimpleYamlListOfObjects(await Deno.readTextFile(MANUAL_PATH))
    : [];

  const apiKey = await loadOpenAlexApiKey();
  const userAgent = config.contact_email
    ? `LasaiBarrenadaWebpage/2.0 (mailto:${config.contact_email})`
    : "LasaiBarrenadaWebpage/2.0 (https://orcid.org/0000-0001-8020-0210)";

  let fetched: Publication[] = [];
  let authorStats: { cited_by_count: number; h_index: number; i10_index: number } | null = null;
  let sourceLabel = "OpenAlex";

  try {
    console.log(`[sync-publications] Fetching publications & collaborations since ${config.from_year} via OpenAlex...`);
    const res = await fetchFromOpenAlex(profiles, config, apiKey, userAgent);
    fetched = res.pubs;
    authorStats = res.authorStats;
  } catch (err) {
    console.warn(`[sync-publications] OpenAlex failed (${String(err)}).`);
  }

  if (fetched.length === 0) {
    if (hasCache) {
      console.warn("[sync-publications] Preserving existing local publication cache.");
      return;
    }
    console.warn("[sync-publications] Trying ORCID Public API fallback...");
    sourceLabel = "ORCID Public API";
    try {
      fetched = await fetchFromOrcidFallback(profiles, config);
    } catch (err) {
      console.warn(`[sync-publications] ORCID fallback failed (${String(err)}).`);
    }
  }

  if (fetched.length === 0) {
    throw new Error("[sync-publications] Could not fetch publications and no cache exists.");
  }

  const merged = mergeAndDeduplicate(fetched, manualRaw, profiles, config);
  const today = new Date().toISOString().slice(0, 10);
  const earliestYear = merged.reduce(
    (min, p) => Math.min(min, p.year),
    merged[0]?.year ?? config.from_year,
  );

  let collabs: CollaborationData | null = null;
  try {
    collabs = await buildCollaborationData(merged, config, apiKey, userAgent, earliestYear);
  } catch (err) {
    console.warn(`[sync-publications] Collaboration map geocoding warning: ${String(err)}`);
  }

  if (!collabs && (await fileExists(OUT_COLLABS_JSON_PATH))) {
    try {
      collabs = JSON.parse(await Deno.readTextFile(OUT_COLLABS_JSON_PATH)) as CollaborationData;
    } catch {
      collabs = null;
    }
  }

  const totalCitations = merged.reduce((sum, p) => sum + (p.cited_by || 0), 0);
  const computedH = calculateHIndex(merged.map((p) => p.cited_by || 0));
  const computedI10 = merged.filter((p) => (p.cited_by || 0) >= 10).length;

  const careerCitations = Math.max(totalCitations, authorStats?.cited_by_count ?? 0);
  const hIndex = Math.max(computedH, authorStats?.h_index ?? 0);
  const i10Index = Math.max(computedI10, authorStats?.i10_index ?? 0);

  await Deno.writeTextFile(
    OUT_PUBS_PATH,
    serializePublicationsYaml(
      merged,
      `# AUTO-GENERATED by scripts/sync-publications.ts on ${today} from ${sourceLabel}\n# Edit data/profile.yml, data/publications_config.yml, or data/publications_manual.yml instead.`,
    ),
  );

  const metrics: ProfileMetricsData = {
    updated: today,
    source: sourceLabel,
    pub_count: merged.length,
    total_citations: totalCitations,
    career_citations: careerCitations,
    h_index: hIndex,
    i10_index: i10Index,
  };
  await Deno.writeTextFile(OUT_METRICS_PATH, JSON.stringify(metrics, null, 2) + "\n");

  if (collabs) {
    await Deno.writeTextFile(OUT_COLLABS_JSON_PATH, JSON.stringify(collabs, null, 2) + "\n");
    await Deno.writeTextFile(
      OUT_COLLABS_JS_PATH,
      `// AUTO-GENERATED by scripts/sync-publications.ts on ${today}\nwindow.__COLLAB_DATA__ = ${JSON.stringify(collabs)};\n`,
    );
  }

  await updateVariablesFile({
    pub_count: merged.length,
    total_citations: totalCitations,
    career_citations: careerCitations,
    h_index: hIndex,
    from_year: earliestYear,
    collab_institutions: collabs?.total_institutions ?? 0,
    collab_countries: collabs?.total_countries ?? 0,
    collab_continents: collabs?.total_continents ?? 0,
    last_synced: today,
    sync_source: sourceLabel,
  });

  console.log(
    `[sync-publications] Synced ${merged.length} unique papers (${careerCitations} citations, h-index ${hIndex}) and ${collabs?.total_institutions ?? 0} collaborating institutions across ${collabs?.total_countries ?? 0} countries (${collabs?.partners.length ?? 0} city hubs) from ${sourceLabel}.`,
  );
}

await main();
