# AI Assistant Memory — Lasai Barreñada's Academic Website

Personal academic Quarto website for Lasai Barreñada, a medical statistician at KU Leuven, styled in a crisp, architectural **Editorial Academic Blue** design system (inspired by Odei Barreñada's Quarto site).  
**Live URL:** https://lasaibarrenada.github.io/  
**Source repo:** https://github.com/LasaiBarrenada/LasaiBarrenada.github.io/

---

## Before you do anything

**Always read `MAINTENANCE.md` before touching any file.** It is the authoritative guide to how every part of the site works, and it is kept up to date after every session. This AGENTS.md is a quick-start summary; MAINTENANCE.md has the full detail.

## After every change

**Always update `MAINTENANCE.md`, `AGENTS.md`, and the `sync-website` skill (`.agents/skills/sync-website/`) at the end of every session (or after any meaningful change).** All three must stay in sync with the actual state of the site:
- If you add, remove, or modify any feature, page, style rule, or gotcha, document it in `MAINTENANCE.md` and `AGENTS.md` before finishing.
- If you add, remove, or rename pages, spreadsheets, BibTeX files, `resources/` patterns, custom CSS files, schemas, CSS cache-buster links, CV sync rules, or build/freeze steps, update `.agents/skills/sync-website/` (`SKILL.md`, `references/source-mapping.md`, `scripts/detect_changes.R`, and `scripts/verify_site.R`) accordingly.
- When a site rebuild finishes cleanly, re-run `Rscript .agents/skills/sync-website/scripts/detect_changes.R --update-state` when updating the baseline snapshot so `.sync_state.json` reflects the updated site.

---

## Project structure

```
_quarto.yml                  # Site config: white navbar, footer, cosmo + styles.scss + editorial.css, pre-render sync, search:false
_variables.yml               # Global variables: last_updated + OpenAlex & collaboration metrics (pub_count, career_citations, h_index, collab_*, last_synced)
.github/workflows/weekly-publish.yml # Push to main, weekly Tuesday 06:00 UTC + manual workflow_dispatch build, verify & direct Pages deploy
.agents/skills/sync-website/ # Workspace skill to detect manual changes & rebuild full site
scripts/
  sync-publications.ts       # Deno pre-render script: OpenAlex + ORCID sync, deduplication, topics, metrics & KU Leuven global collaboration map data
data/
  profile.yml                # Researcher profile & ORCID single source of truth
  publications_config.yml    # Sync start year, topic overrides, excluded DOIs
  publications_manual.yml    # Newly published/forthcoming entries merged until indexed under ORCID in OpenAlex
  publications.yml           # Auto-generated Quarto listing data (with topics & Open Access links)
  collaborations-data.js/.json # Auto-generated KU Leuven global collaboration hubs, country counts & joint papers
  profile_metrics.json       # Auto-generated OpenAlex citation/h-index snapshot
templates/
  publications.ejs           # Editorial Quarto listing template (bibliography + sticky sidebar filters + BibTeX export)
assets/
  collab-map.js              # Interactive D3/TopoJSON global collaboration map (KU Leuven origin, Editorial Academic Blue)
  talks-map.js               # Interactive D3/TopoJSON conference & travel map (from conferences.xlsx + geocache.csv)
  vendor/
    d3.min.js                # Locally bundled D3 v7.9.2
    topojson-client.min.js   # Locally bundled TopoJSON client
    countries-50m.js         # Locally bundled Natural Earth 50m world atlas
index.qmd                    # Landing page (editorial masthead, framed portrait, live stats, LOESS particle canvas Easter egg)
projects/
  projects-page.qmd          # Editorial masthead + Milestones & Honours + filterable 2-column grid (reads projects.xlsx)
  projects.xlsx              # Data source for projects grid, honours strip, and OSF paper links
speaking/
  speaking-page.qmd          # Talks page — editorial masthead + timeline + Leaflet map (reads conferences.xlsx)
  conferences.xlsx           # Data source for talks timeline, map, and CV presentations
  geocache.csv               # Cached city coordinates for the Talks Leaflet map
Publications/
  publications-page.qmd      # Editorial masthead + Global Collaboration Map + OpenAlex/ORCID searchable bibliography + sidebar filters
software/
  software-page.qmd          # Software page — GitHub (R build cache + JS), KU Leuven GitLab (R), OSF (R)
cv/
  cv-page.qmd                # HTML CV page (editorial masthead + 2-column cv-row layout + sticky TOC, freeze:false, dynamic talks, JS bolding)
  CV.qmd                     # PDF CV source (quarto-cv-pdf format, dynamic talks)
  cv.pdf                     # Rendered PDF linked from cv-page
  peer_bib.bib               # BibTeX publications list (Zotero-managed, NEVER edit manually)
html/
  styles.scss                # Global SCSS theme overrides (cosmo + crisp Editorial Academic Blue + underline navbar + paper footer)
  editorial.css              # Core editorial layout system (mastheads, sharp 3-4px buttons/tags, Collaboration Map, Publications, CV, responsive/print)
  projects.css               # Honours strip, filter bar, and 2-column grid CSS for Projects page
  timeline.css               # Timeline CSS for speaking page
  software.css               # Card grid CSS for the software page
  landing_page_styles.css    # Hero masthead, CTA buttons, and LOESS canvas controls
  seo.html                   # Meta author tag + Google Fonts (Source Serif 4, Source Sans 3, JetBrains Mono)
img/
  lb_logo_opt1.svg           # Original > LB R-prompt + calibration curve logo adapted in #131B24 & #1B4D7E for light navbar
  favicon.svg                # Clean #1B4D7E square (rx="4") with white LB
  lasai_headshot.png         # Profile photo on landing page
  website_thumbnail.png      # Social preview image
resources/                   # Talk slides & poster files on main branch (not copied to _site/)
404.qmd                      # Custom 404 page — editorial 4{NA}4 R theme + sharp home button
license/index.qmd            # License page (MIT code + copyright content + acknowledgements)
MAINTENANCE.md               # Full maintenance guide — always read this first
AGENTS.md                    # This file
```

---

## Key site behaviours

### Design system — Crisp Architectural Editorial Academic Blue
- **Typography** (`html/seo.html`): **Source Serif 4** (`wght@400..600` + italic) for sharp scholarly display/headings/brand, **Source Sans 3** for body/UI, **JetBrains Mono** for metadata, stats, dates, DOIs, and badges.
- **Geometry**: Crisp rectilinear architectural styling throughout — `3px–4px` corners on buttons, cards, map frames, filters, and badges (while keeping the circular `border-radius: 50%` headshot portrait); flat alabaster paper mastheads (`#F5F8FA`); uppercase inline kicker with square terracotta accent mark; bottom-bar underline navbar active states (no roundy pills, no `Fraunces` soft display font).
- **Palette** (`html/editorial.css` & `html/styles.scss`): Deep KU Leuven slate-blue accent (`#1B4D7E` / `#12375C`), cool alabaster paper (`#F5F8FA`), crisp white surfaces (`#FFFFFF`), hairline borders (`#D6E0E9`), deep slate ink (`#131B24`), warm terracotta secondary micro-accent (`#A44A2D`), and muted OA/milestone green (`#1E6B4B`).
- All main pages use `page-layout: custom` and `body-classes: page-editorial`. Because Quarto injects `#quarto-content > * { padding-top: 0 }` (ID specificity), `html/editorial.css` and `html/landing_page_styles.css` explicitly style `#quarto-content > .masthead`, `#quarto-content > .hero-masthead`, `#quarto-content > .editorial-section`, `#quarto-content > .pubs-page-wrap`, `#quarto-content > .cv-wrap`, and `#quarto-content > .prose-wrap`.

### Freeze & Pre-render Sync
`execute: freeze: true` globally. **Exceptions:** `projects-page.qmd`, `speaking-page.qmd`, `software-page.qmd`, and `cv/cv-page.qmd` have `freeze: false` and always re-execute on render. All R chunks reading `.xlsx` files include a `read_xlsx_compat()` helper (`openxlsx::read.xlsx` with `readxl::read_excel` fallback), and `speaking-page.qmd` includes a direct ArcGIS REST JSON fallback if `tidygeocoder` is absent.  
`Publications/publications-page.qmd` requires **zero R packages**: `_quarto.yml` runs `scripts/sync-publications.ts` as a `pre-render` script via Quarto's bundled Deno runtime (30-min cache; override with `$env:FORCE_PUB_SYNC="1"` or `$env:SKIP_PUB_SYNC="1"`).

### Deployment
```bash
quarto render             # syncs OpenAlex cache & builds _site/
quarto preview            # local hot-reload at localhost:22222
quarto publish gh-pages   # manual branch deployment; requires Pages source set to gh-pages
```
The weekly workflow deploys directly using GitHub Pages Actions (Settings → Pages → Source: GitHub Actions), not the `gh-pages` branch. Push all required sources to `main`; it triggers automatically on every push to `main`, runs weekly at Tuesday 06:00 UTC, or can be started manually from Actions on `main`. It verifies the freshly rendered lowercase CV PDF and site before deployment; OpenAlex failures may retain the checked-in cache. An `OPENALEX_API_KEY` Actions secret is optional. See `MAINTENANCE.md` for setup and scheduling caveats.
`_quarto.yml` lists `"img/**"`, `"html/*.css"`, `"assets/vendor/d3.min.js"`, `"assets/vendor/topojson-client.min.js"`, `"assets/vendor/countries-50m.js"`, `"assets/collab-map.js"`, `"assets/talks-map.js"`, `"data/collaborations-data.js"`, `"data/collaborations.json"`, and `"_redirects"` under `project: resources:`. The 4 page-specific `<link>` tags (`landing_page_styles.css`, `projects.css`, `timeline.css`, `software.css`) include `?v=20261208` cache-busting query strings — bump `?v=YYYYMMDD` whenever editing any of those files.

### Workspace Sync Skill (`.agents/skills/sync-website/`)
- Use the `sync-website` workspace skill whenever rebuilding the site after manual edits to spreadsheets, BibTeX exports, `resources/` slides/posters, CV files, `data/*.yml`, `assets/collab-map.js`, or CSS.
- `scripts/detect_changes.R` pulls `Curriculum.xlsx` from `.local_config.json` (gitignored), detects git/MD5 diffs (using `openxlsx` or `readxl` fallback), and prints actionable sync hints.
- `scripts/verify_site.R` validates built outputs in `_site/` (10 structural & data checks including collaboration map origin/hub coordinates and bibliography integrity); the workflow stops before `git commit` / `quarto publish gh-pages` for user review.

### Search
Disabled globally with `search: false` in `_quarto.yml`. Do NOT add it back without being asked.

### Navbar & Footer
- Crisp white editorial navbar (`background: white`, `foreground: dark`, `border: true`, `pinned: false`) with `#131B24` dark hamburger icon.
- Logo: Original `img/lb_logo_opt1.svg` (`> LB` R-console prompt + blue sigmoid calibration curve, `viewBox="0 0 84 48"`, `width="63" height="36"`, CSS `width: auto !important; max-height: 32px`).
- Title: `"Lasai Barreñada"` in Source Serif 4.
- Tabs (left): **Home**, **Projects**, **Talks** (file is in `speaking/`), **CV**, **Publications**, **Software** — clean underline active indicator (`border-bottom: 2px solid #1B4D7E`).
- Social icons (right): Google Scholar, ORCID, LinkedIn, email — all with `aria-label`.
- Mobile (`@media (max-width: 991.98px)` in `html/editorial.css`): `#quarto-header .navbar-brand-container` forced `order: 0; margin-right: auto`, `.navbar-toggler` `order: 1`, `.navbar-collapse` `order: 2; flex-basis: 100%`, and `.navbar-container` `flex-wrap: wrap` so logo stays flush left, hamburger flush right, and menu expands cleanly below.
- Footer on `#F5F8FA` paper with top border, copyright, Source Code, License, `Last updated: {{< var last_updated >}}`, and Quarto link.

---

## Landing page (`index.qmd`)

Editorial masthead (`.masthead.hero-masthead`) featuring:
- Crisp uppercase kicker (`Medical Statistician · FWO Postdoctoral Fellow · KU Leuven`), `.hero_title` in Source Serif 4 (`Hi, I'm Lasai Barreñada.` — avoids `<h1>` so Quarto 1.9+ never hoists it), italic serif tagline, Lasai's full bio paragraphs & links (`IOTA`, `Ben Van Calster`, `Laure Wynants`, `Dirk Timmerman`, `ADNEX`, `mailto:lasai.barrenadataleb@kuleuven.be`), circular `.masthead-portrait` headshot (`img/lasai_headshot.png`), 3 sharp `4px` CTA buttons (**Explore Projects →**, **Publications**, **CV (PDF)**), and live OpenAlex stats (`{{< var pub_count >}} papers · {{< var career_citations >}} citations · h-index {{< var h_index >}}`).
- **Interactive LOESS Easter egg** layered seamlessly behind `.masthead-inner`: `#hero-canvas` (60 slate-blue particles + connections, `pointer-events: none`), click background to place terracotta data points, fits tricube LOESS curve (span 0.75) in `#1B4D7E` at 10 dots showing `R²` and `"This is basically my job :)"`, `"⟳ Random data"` mono button at `top: 56px` (hidden below `700px`), 11th click resets.

---

## Projects page (`projects/projects-page.qmd`)

- **Public-visibility policy**: Papers/manuscripts must **only** appear on the site once published, posted as a public preprint (arXiv, medRxiv, bioRxiv, Zenodo, OSF), or presented/scheduled at a conference (`speaking/conferences.xlsx`). Keep in-preparation or privately submitted manuscripts hidden until then.
- Compact editorial masthead + R chunk `tl-projects` (`projects/projects.xlsx`) rendering:
  1. **Milestones & Honours** (`.proj-honours-grid`): Green milestone card with inline SVG laurel branches flanking `"Dr. Barreñada"` and warm gold award cards (🏆).
  2. **Research Projects** (`.proj-filter-bar` + `.proj-grid`): Category filter buttons (`All`, `Methodology`, `Clinical Utility`, `Ovarian Cancer`, `Preprints & Upcoming`) above a responsive 2-column grid with 3-line clamped summaries + `Read more ▸` toggles and crisp footer links.
- ⚠️ Keep R-generated HTML lines at ≤ 3 spaces leading indentation. Styled via `html/projects.css?v=20261208`.

---

## Talks page (`speaking/speaking-page.qmd`)

- **All conferences allowed (including upcoming)** in `speaking/conferences.xlsx` (blank `Type` renders `"Upcoming"`).
- Compact editorial masthead + D3/TopoJSON travel map at the top ("My scientific adventure", `assets/talks-map.js` matching the Publications map with `World | Europe | North America` views, format filter, terracotta `#A44A2D` grouped city conference markers + arcs from Leuven, slate-blue `#1B4D7E` affiliated institution markers for KU Leuven, UMC Utrecht, Memorial Sloan Kettering, city quick chips, pinned detail card, and bidirectional map ↔ timeline linking) + filter bar (`All | Talks | Posters`) + editorial timeline with year dividers (`html/timeline.css?v=20261208`).
- Geocoding uses `speaking/geocache.csv` first, falling back to `tidygeocoder` or direct ArcGIS REST JSON for uncached cities. Slides/posters stay in `resources/` on `main` (linked via GitHub `blob/main/resources/<file>`).

---

## Publications page (`Publications/publications-page.qmd`)

- Powered by **`scripts/sync-publications.ts`** (Deno pre-render) + **`assets/collab-map.js`** + **`templates/publications.ejs`** (Quarto custom listing):
  - Fetches works & author metrics live from **OpenAlex** via ORCID `0000-0001-8020-0210` (recovering `raw_source_name` for journals where `source` is null, e.g., *Journal of Reproducible Health Sciences*), with **ORCID Public API** fallback and offline cache preservation.
  - Merges `data/publications_manual.yml` (for freshly published papers before OpenAlex ORCID linkage), filters out noise (`dataset`, `software`, `peer-review`, `erratum`, `conference-abstract`, `KU Leuven RDR` replication data), deduplicates preprint/published pairs by DOI, title, and Jaccard/overlap similarity, classifies into 5 Lasai research topics (`Calibration & Validation`, `Clinical Utility & Decision Making`, `Ovarian Cancer & IOTA`, `Uncertainty & Machine Learning`, `Reproducibility & Code Sharing`), and extracts non-KU Leuven co-authoring institutions + coordinates via OpenAlex `/institutions` into `data/collaborations.json` and `data/collaborations-data.js`.
- **Interactive Global Collaboration Network Map** (`assets/collab-map.js` + bundled D3/TopoJSON/Natural Earth 50m): Centered on **KU Leuven (Leuven, Belgium)** in Editorial Academic Blue (`#EFF4F8` ocean, `#CFE0EE/#8EB5D6/#4E82B4` choropleth, `#1B4D7E` partner hubs & arcs, `#A44A2D` Leuven origin), featuring **World | Europe | North America** projections, Research Topic filter dropdown, `+ / - / Reset` zoom controls (wheel disabled), top hub quick chips, hover tooltips, and click-to-pin paper cards.
- **Editorial bibliography + sticky sidebar** below the map: instant search, sort by date/citations/title, simultaneous cross-filtering by **Research Topic × Publication Type × Year**, URL hash persistence, per-paper **BibTeX** copy button, Open Access + DOI links, and **Export BibTeX (.bib)** for the currently filtered view.

---

## Software page (`software/software-page.qmd`)

- Compact editorial masthead + 3 responsive 2-column card grids (`html/software.css?v=20261208`, `freeze: false`):
  1. **GitHub** (`LasaiBarrenada` + `CONTRIB_REPOS` in `window.GITHUB_BUILD_CACHE` with live background JS refresh).
  2. **GitLab (KU Leuven)** (`u0158158` at `gitlab.kuleuven.be`, fetched at build time by R).
  3. **OSF** (`pgkjv`, fetched at build time by R with `projects.xlsx` `OSF_ID` + `osf_extra_papers` links and child components).

---

## CV pages (`cv/cv-page.qmd`, `cv/CV.qmd`, `cv/cv_onlypubs.qmd`)

- `cv/cv-page.qmd` (`freeze: false`) uses a compact editorial masthead with `"Clinical Prediction Model Researcher"` subtitle, primary `"Download PDF"` CTA (`cv.pdf`), live metrics, a 2-column `.cv-layout` with two-column `.cv-row` timeline entries + sticky right `"On this page"` navigator, dynamic Conference Presentations from `speaking/conferences.xlsx`, JS author bolding inside `#refs`, and synced Grants / Peer Review / Scientific Memberships and Service (STRATOS, ISCB Early Career Biostatisticians Committee chair, FEPS YAN Fellow, Associate Editor at *Diagnostic and Prognostic Research*).
- `cv/CV.qmd` renders the LaTeX PDF CV (`quarto-cv-pdf`) with dynamic talks (`read_xlsx_compat`) and `highlight-author.lua`.
- ⚠️ **Never manually edit `cv/*.bib` files** — they are exported/managed by Zotero.

---

## Common gotchas

| Gotcha | Detail |
|---|---|
| Quarto `#quarto-content > * { padding-top: 0 }` | Quarto injects an ID-specificity zero top-padding rule on `page-layout: custom`; keep `#quarto-content > .masthead` / `.hero-masthead` / `.editorial-section` / `.pubs-page-wrap` / `.cv-wrap` / `.prose-wrap` selectors in `html/editorial.css` and `html/landing_page_styles.css` |
| Mobile navbar order | Quarto sets `.navbar-brand-container { order: 2 }` on mobile; keep `#quarto-header .navbar-brand-container { order: 0 !important; margin-right: auto !important; }` and `.navbar-toggler { order: 1 !important; }` in `html/editorial.css` |
| 4-space indent in R-generated HTML | Pandoc treats it as a code block — keep all `sprintf`/`cat` templates ≤ 3 spaces |
| Search reappearing | Disabled with `search: false` in `_quarto.yml` — never remove it |
| Publications cache | `scripts/sync-publications.ts` skips API calls if `data/publications.yml` is <30 min old; set `$env:FORCE_PUB_SYNC="1"` to force refresh or `$env:SKIP_PUB_SYNC="1"` for offline builds |
| R 4.6.0 missing `openxlsx`/`tidygeocoder` | All `.qmd` R chunks and `detect_changes.R` use `read_xlsx_compat()` (`openxlsx` → `readxl` fallback) and direct ArcGIS REST fallback |
| Never manually edit `cv/*.bib` | Zotero-managed; only flag missing entries as an advisory reminder |
| In-prep / unpublished papers | Only add papers once published, posted as a public preprint, or presented/scheduled at a conference (**all conferences, including upcoming ones, may appear on Talks/CV**) |
| Logo SVG dimensions & aspect ratio | `img/lb_logo_opt1.svg` is a horizontal `> LB` wordmark (`viewBox="0 0 84 48"`, `width="63" height="36"`); keep `.navbar-logo { width: auto !important; max-height: 32px; }` in `html/styles.scss` and dark ink `#131B24` + `#1B4D7E` for the white navbar |
