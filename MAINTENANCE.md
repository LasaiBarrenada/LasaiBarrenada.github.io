# Website Maintenance Guide

Personal academic website built with [Quarto](https://quarto.org/) in a crisp, restrained **Editorial Academic Blue** design system (inspired by Odei Barreñada's Quarto academic site).  
**Live URL:** https://lasaibarrenada.github.io/  
**Source repo:** https://github.com/LasaiBarrenada/LasaiBarrenada.github.io/

---

## Quick Reference

| What do you want to update? | File to edit |
|---|---|
| Bio text / photo | `index.qmd` / `img/lasai_headshot.png` |
| Add a new project | `projects/projects.xlsx` |
| Add a conference talk | `speaking/conferences.xlsx` (auto-updates Talks page + HTML & PDF CVs) |
| Add talk slides / poster PDF | `resources/` (linked via GitHub `blob/main/resources/<file>` in `speaking/conferences.xlsx`) |
| Force re-geocoding of a city | Remove its row from `speaking/geocache.csv` (or delete the file) and render |
| Add a CV entry or scientific service role | `cv/CV.qmd` and `cv/cv-page.qmd` |
| Add a publication to the CV PDF / HTML CV | Re-export `cv/peer_bib.bib` from Zotero (do not edit `.bib` manually) |
| Configure Publications sync / topic overrides / exclusions | `data/publications_config.yml` & `data/profile.yml` |
| Add a freshly published paper before OpenAlex ORCID linkage | `data/publications_manual.yml` |
| Force fresh OpenAlex sync on Publications | `$env:FORCE_PUB_SYNC="1"; quarto render` |
| Customize collaboration map cartography / views | `assets/collab-map.js` & `html/editorial.css` |
| Replace navbar logo | `img/lb_logo_opt1.svg` (light-background `> LB` R-prompt + calibration curve SVG with explicit `width`/`height`) |
| Replace browser tab icon (favicon) | `img/favicon.svg` |
| Exclude/include a GitHub repo on Software page | Edit `EXCLUDE_REPOS` / `CONTRIB_REPOS` in `software/software-page.qmd` |
| Link a paper to an OSF card on Software page | Add the OSF node ID in the `OSF_ID` column of `projects/projects.xlsx`, or add to `osf_extra_papers` in the R chunk |
| Change navbar links or social icons | `_quarto.yml` |
| Change global palette / typography / editorial layout | `html/styles.scss` & `html/editorial.css` |
| Change page-specific styles | `html/landing_page_styles.css`, `html/projects.css`, `html/timeline.css`, `html/software.css` (and bump `?v=YYYYMMDD`) |
| Change page footer text | `_quarto.yml` → `page-footer` |
| Update "last updated" date | `_variables.yml` (`last_updated:` is preserved by the sync script) |
| Edit the license page | `license/index.qmd` |
| Sync & rebuild site after manual edits | Run the `sync-website` workspace skill (`.agents/skills/sync-website/`) |

---

## 1. How to Rebuild and Deploy

**Render the site locally** (runs `scripts/sync-publications.ts` pre-render and generates `_site/`):
```powershell
quarto render
```

**Force a fresh live sync from OpenAlex / ORCID** (bypassing the 30-min local cache):
```powershell
$env:FORCE_PUB_SYNC="1"; quarto render
```

**Instant offline render** (skips network calls in `sync-publications.ts`):
```powershell
$env:SKIP_PUB_SYNC="1"; quarto render
```

**Preview locally** (hot-reload on port 22222):
```powershell
quarto preview
```

**Weekly automated updates (GitHub Actions):**
- Commit and push the workflow and all required site sources to `main`. In **Settings → Pages**, set the source to **GitHub Actions**. The workflow runs every **Tuesday at 06:00 UTC** and can also be started from **Actions → Weekly Website Update & Publish → Run workflow**, selecting `main`.
- It renders `cv/CV.qmd` as lowercase `cv/cv.pdf`, rebuilds the site with `FORCE_PUB_SYNC=1`, runs `verify_site.R`, and deploys `_site/` directly to GitHub Pages only if verification succeeds. It does not update `main` or the `gh-pages` branch. Optionally add an `OPENALEX_API_KEY` repository Actions secret for OpenAlex; no personal access token is required for deployment. The publication sync may retain the checked-in cache if OpenAlex is unavailable; inspect the run logs for warnings.
- GitHub may delay scheduled runs or disable them after 60 days of repository inactivity. Check the Actions tab for failures and re-enable the schedule if needed.

**Publish manually from the local checkout** (requires Pages source **Deploy from a branch**, `gh-pages` / root; incompatible with the GitHub Actions source above unless you switch the setting):
```powershell
quarto publish gh-pages
```

---

## 2. The Freeze Mechanism & R Compatibility

`execute: freeze: true` is set globally in `_quarto.yml`, with `freeze: false` set on:
- `projects/projects-page.qmd`
- `speaking/speaking-page.qmd`
- `software/software-page.qmd`
- `cv/cv-page.qmd`

All R chunks that read Excel workbooks (`projects-page.qmd`, `speaking-page.qmd`, `software-page.qmd`, `cv-page.qmd`, `cv/CV.qmd`, and `.agents/skills/sync-website/scripts/detect_changes.R`) use a `read_xlsx_compat()` helper that prefers `openxlsx::read.xlsx()` and falls back automatically to `readxl::read_excel()`. Similarly, `speaking-page.qmd` uses `speaking/geocache.csv` first and falls back to `tidygeocoder` or direct ArcGIS REST JSON if an uncached city is added.

`Publications/publications-page.qmd` executes **zero R code** and requires no `scholar` package — it uses a Quarto EJS listing (`templates/publications.ejs`) backed by `data/publications.yml` and `data/collaborations-data.js`, automatically maintained by `scripts/sync-publications.ts` using Quarto's bundled Deno runtime.

---

## 3. Landing Page — `index.qmd`

Uses `page-layout: custom` and `body-classes: page-editorial` with `<link rel="stylesheet" href="html/landing_page_styles.css?v=20261208">`:

- **Editorial Masthead (`.masthead.hero-masthead`)**:
  - Clean flat alabaster paper surface (`#F5F8FA`) with crisp uppercase mono kicker (`Medical Statistician · FWO Postdoctoral Fellow · KU Leuven`) and square terracotta accent mark (`#A44A2D`).
  - Title uses `<div class="hero_title">` in **Source Serif 4** (never `<h1>`, preventing Quarto 1.9+ from hoisting it into a title block).
  - Italic Source Serif 4 tagline, Lasai's full bio paragraphs & links (`IOTA`, `Ben Van Calster`, `Laure Wynants`, `Dirk Timmerman`, `ADNEX`, `mailto:lasai.barrenadataleb@kuleuven.be`).
  - Profile headshot (`img/lasai_headshot.png`) in a circular frame (`.masthead-portrait`, `border-radius: 50%`).
  - Meta row with 3 sharp `4px`-corner CTA buttons (**Explore Projects →**, **Publications**, **CV (PDF)**) and right-aligned live OpenAlex stats (`{{< var pub_count >}} papers · {{< var career_citations >}} citations · h-index {{< var h_index >}}`).
- **Interactive LOESS Regression Easter Egg**:
  - Background `#hero-canvas` (`pointer-events: none`) renders 60 floating slate-blue (`rgb(27, 77, 126)`) particles and connecting lines.
  - Clicking anywhere on the masthead background (outside links/buttons) places warm terracotta (`#A44A2D`) data points with a pop-in animation and progress counter (`3 / 10`).
  - At `MAX_DOTS = 10`, fits a **LOESS curve** (tricube kernel, `span = 0.75`) in `#1B4D7E` and displays `R²` + `"This is basically my job :)"` in JetBrains Mono / Source Sans 3.
  - `"⟳ Random data"` mono button (`#random-btn`, `4px` corners, `top: 56px`, hidden below `700px` on mobile) instantly generates 10 random points and fits the curve. The 11th click resets.

---

## 4. Projects Page — `projects/projects-page.qmd`

Uses `page-layout: custom`, `body-classes: page-editorial`, a compact editorial masthead, and `<link rel="stylesheet" href="../html/projects.css?v=20261208">`. The `tl-projects` R chunk reads `projects/projects.xlsx` and renders two sections inside `.editorial-section`:

1. **Milestones & Honours** (`.proj-honours-grid`): Horizontal strip for `Category %in% c("Milestone", "Award")` sorted by `-Year, -Month` with crisp `4px`-corner cards.
   - PhD Milestone (`.proj-honour-milestone`): Muted green accent (`#1E6B4B`) and `.proj-laurel-pill` (`3px` tag) with inline SVG laurel branches flanking `"Dr. Barreñada"`.
   - Awards (`.proj-honour-award`): Warm gold accent (`#B8861A`) and 🏆 award tag.
2. **Research Projects** (`.proj-filter-bar` + `.proj-grid`): Crisp `3px` category filter bar (`All`, `Methodology`, `Clinical Utility`, `Ovarian Cancer`, `Preprints & Upcoming`) above a responsive 2-column grid (1 column below `760px`) with category-colored top rules, mono status tags, Source Serif 4 titles, 3-line clamped summaries with `Read more ▸` / `Show less ▾` toggles, and `3px` footer links.
- **Public-visibility rule**: Do **not** add papers/manuscripts to `projects/projects.xlsx` (or elsewhere on the site) until they are published, posted as a public preprint (arXiv, medRxiv, bioRxiv, Zenodo, OSF), or presented/scheduled at a conference (`speaking/conferences.xlsx`).
- ⚠️ Keep every line of R-generated HTML at ≤ 3 spaces leading indentation so Pandoc does not treat it as a code block.

### `projects/projects.xlsx` columns
`Title`, `Year`, `Month`, `Venue`, `OSF_ID`, `Link_1_name`, `Link_1`, `Link_2_name`, `Link_2`, `Link_3_name`, `Link_3`, `Summary`, `Category` (`Methodology`, `Clinical Utility`, `Ovarian Cancer`, `Milestone`, `Award`), `Status` (`Published`, `Accepted`, `Preprint`, `Upcoming`, `Milestone`, `Award`), `First_Author`.

---

## 5. Talks Page — `speaking/speaking-page.qmd`

Appears as **"Talks"** in the navbar. **All conferences — including upcoming ones — may appear on the website** (`speaking/conferences.xlsx`, Talks page, and CV; leave `Type` blank to render with an `"Upcoming"` badge).

1. **Interactive Conference & Travel Map ("My scientific adventure")** at the top of the page: Reads `speaking/conferences.xlsx`, checks `speaking/geocache.csv`, and queries ArcGIS only for uncached cities. Built with **D3/TopoJSON** (`assets/talks-map.js` + bundled Natural Earth 50m cartography) matching the Publications Collaboration Map (`World | Europe | North America` views, format filter `All | Talks | Posters | Upcoming`, `+ / - / Reset` zoom controls with wheel disabled, city quick chips, and click-to-pin detail card).
   - Terracotta (`#A44A2D`) markers = conference cities (with arcs radiating from Leuven); slate-blue (`#1B4D7E`) markers = affiliated institutions (`KU Leuven`, `UMC Utrecht`, `Memorial Sloan Kettering`).
   - Bidirectional linking: pinned city `"Show in timeline ↓"` (`window._scrollToEntry`, auto-resets filters if hidden and flashes `.tl-highlight`) and timeline `"Locate on map ↑"` (`window._focusMapEntry`, scrolls to `#talks-map-frame` and pins the city).
2. **Presentation Timeline** (`tl-speaking`, styled via `html/timeline.css?v=20261208`) below the map: Crisp `3px` filter buttons (`All | Talks | Posters`) inside a `.section-bar` above a vertical timeline with mono year dividers and `4px`-corner editorial cards.
3. **Talk slides & posters (`resources/`)**: Stored on `main` (not bundled into `_site/`) and linked in `speaking/conferences.xlsx` via `https://github.com/LasaiBarrenada/LasaiBarrenada.github.io/blob/main/resources/<URL-encoded-filename>`.

---

## 6. Publications Page — `Publications/publications-page.qmd`

Powered by an automated **OpenAlex + ORCID** pre-render pipeline (`scripts/sync-publications.ts`, zero R dependencies) paired with an interactive **Global Collaboration Network Map** (`assets/collab-map.js`) and **Editorial Bibliography + Sticky Sidebar**:

### Automated Sync (`scripts/sync-publications.ts`)
- Runs automatically on `quarto render` (30-min cache; use `$env:FORCE_PUB_SYNC="1"` to refresh immediately, or `$env:SKIP_PUB_SYNC="1"` offline; optional `OPENALEX_API_KEY` env var / `.env` file).
- Pulls works and author citation stats (`cited_by_count`, `h_index`, `i10_index`) from **OpenAlex** via ORCID `0000-0001-8020-0210` (recovering `raw_source_name` when `primary_location.source` is null), with automatic **ORCID Public API** fallback and offline cache preservation.
- Merges `data/publications_manual.yml` (used for freshly published papers like *The Fundamental Problem of Risk Prediction for Individuals* before OpenAlex links them to ORCID; automatically deduplicated once indexed).
- Filters out noise (`dataset`, `software`, `peer-review`, `erratum`, `conference-abstract`, `KU Leuven RDR` replication datasets, `"Authors' response"`, `"Correction:"`) and deduplicates preprint/published pairs by DOI, exact normalized title, and Jaccard/overlap token similarity (keeping published version > medRxiv/arXiv > OSF/Zenodo while preserving max citation count and Open Access URLs).
- Classifies papers into up to 2 Research Topics (`Calibration & Validation`, `Clinical Utility & Decision Making`, `Ovarian Cancer & IOTA`, `Uncertainty & Machine Learning`, `Reproducibility & Code Sharing`), overridable by DOI in `data/publications_config.yml`.
- Extracts all non-KU Leuven co-authoring institutions from the deduplicated works, batch-fetches institution coordinates via OpenAlex `/institutions`, groups them into city hubs around **KU Leuven (Leuven, Belgium)**, and writes `data/publications.yml`, `data/collaborations.json`, `data/collaborations-data.js`, `data/profile_metrics.json`, and updates OpenAlex + collaboration metrics in `_variables.yml` (while preserving `last_updated`).

### Interactive Frontend (`Publications/publications-page.qmd`, `assets/collab-map.js`, `templates/publications.ejs`)
- **Global Collaboration Network Map**: Loads locally bundled `assets/vendor/d3.min.js`, `assets/vendor/topojson-client.min.js`, `assets/vendor/countries-50m.js`, `data/collaborations-data.js`, and `assets/collab-map.js`. Displays 50m Natural Earth cartography in Editorial Academic Blue (`#EFF4F8` ocean, `#CFE0EE / #8EB5D6 / #4E82B4` country choropleth, `#1B4D7E` partner hubs & arcs radiating from `#A44A2D` Leuven), with **World | Europe | North America** views, a **Research Topic** filter dropdown, `+ / - / Reset` zoom controls (wheel zoom disabled so scrolling never traps), top hub quick chips, hover tooltips, and click-to-pin paper inspection cards.
- **Editorial Bibliography & Sticky Sidebar**: Instant keyword/author/journal search, sort by date / citations / title, simultaneous cross-filtering by **Research Topic × Publication Type × Year**, URL hash state (`#topic=...&type=...&year=...`), per-paper **BibTeX** copy button, DOI + green Open Access links, and **Export BibTeX (.bib)** for the currently visible list.

---

## 7. CV — `cv/cv-page.qmd` & `cv/CV.qmd`

| File | Purpose |
|---|---|
| `cv/cv-page.qmd` | **HTML CV** (`page-layout: custom`, `body-classes: page-editorial`, `freeze: false`) — compact editorial masthead with `"Clinical Prediction Model Researcher"` subtitle, `"Download PDF"` primary CTA (`cv.pdf`), live OpenAlex stats, two-column `.cv-row` editorial timeline + sticky right `"On this page"` navigator, dynamic talks from `speaking/conferences.xlsx`, and JS `"Barreñada, L."` bolding in `#refs`. |
| `cv/CV.qmd` | **PDF CV** (`quarto-cv-pdf`) — dynamic talks (`read_xlsx_compat`), `highlight-author.lua` bolding, 1.5 cm / 1.8 cm margins, `jobtitle` below author name in `cv/_extensions/mps9506/quarto-cv/quarto-cv.tex`. |

Keep Experience, Education, Awards & Prizes, Peer Review, Grants, Professional Memberships, and **Scientific Memberships and Service** (STRATOS Early Career Adjunct Member, Chair of ISCB Early Career Biostatisticians Committee, FEPS YAN Fellow, Associate Editor at *Diagnostic and Prognostic Research*) synced in both files.  
⚠️ **Never manually edit `cv/peer_bib.bib` or other `cv/*.bib` files** — they are exported/managed by Zotero.

---

## 8. Software Page — `software/software-page.qmd`

Compact editorial masthead + 3 responsive 2-column card grids (`freeze: false`, styled via `html/software.css?v=20261208`, crisp `4px` cards and `3px` tags):
1. **GitHub Repositories** (`LasaiBarrenada` + `CONTRIB_REPOS`: `BavoDC/CalibrationCurves`, `thomas-sounack/TRIPOD-Code`, `benvancalster/PerfMeasuresOverview`): Build-time R cache (`window.GITHUB_BUILD_CACHE`) eliminates spinner flash and guards against unauthenticated 60 req/hr rate limits, with live background JS refresh. Excluded repos live in `EXCLUDE_REPOS`.
2. **GitLab Projects (KU Leuven)** (`u0158158` at `gitlab.kuleuven.be`): Owned + contributed public projects fetched at build time by R, excluding archived and `gitlab_exclude`, preferring non-web primary languages.
3. **OSF Projects** (`pgkjv`): Top-level public projects + child components fetched at build time by R (OSF API does not support CORS), linking papers via `OSF_ID` in `projects/projects.xlsx` merged with `osf_extra_papers`.

---

## 9. Global Settings, Styles & Branding

- **`_quarto.yml`**: `search: false`, `pre-render: [scripts/sync-publications.ts]`, white editorial navbar (`background: white`, `foreground: dark`, `border: true`, `pinned: false`), left links `Home`, `Projects`, `Talks`, `CV`, `Publications`, `Software`, right social icons (Google Scholar, ORCID, LinkedIn, Email with `aria-label`), paper footer (`#F5F8FA`), `theme: [cosmo, html/styles.scss]`, `css: html/editorial.css`, and explicit `project: resources:` (`img/**`, `html/*.css`, `assets/vendor/d3.min.js`, `assets/vendor/topojson-client.min.js`, `assets/vendor/countries-50m.js`, `assets/collab-map.js`, `assets/talks-map.js`, `data/collaborations-data.js`, `data/collaborations.json`, `_redirects`).
- **Stylesheets**:
  - `html/seo.html`: Loads Google Fonts (**Source Serif 4**, **Source Sans 3**, **JetBrains Mono**) and `<meta name="author">`.
  - `html/styles.scss`: Crisp architectural Editorial Academic Blue Bootstrap/Quarto theme variables (`$accent: #1B4D7E`, `$paper: #F5F8FA`, `$ink: #131B24`, `$border-radius: 0.25rem`), white navbar with bottom-bar active underlines and `width: auto` logo sizing, and paper footer.
  - `html/editorial.css`: Core editorial CSS tokens (`--accent`, `--paper`, `--rule`, `--origin-accent`, etc.), flat paper mastheads, crisp `3px–4px` buttons/tags/frames, circular headshot (`.masthead-portrait`), Global Collaboration Map cartography UI, Publications bibliography/sidebar, CV two-column rows + TOC, mobile navbar override (`#quarto-header .navbar-brand-container { order: 0 !important; margin-right: auto !important; }`, `.navbar-toggler { order: 1 !important; }`, `flex-wrap: wrap !important;`), `#quarto-content > *` padding-top specificity overrides, and `@media print`.
  - Page-specific CSS (`?v=20261208`): `html/landing_page_styles.css`, `html/projects.css`, `html/timeline.css`, `html/software.css`. Always bump `?v=YYYYMMDD` when modifying any of these four files.
- **Branding**:
  - `img/lb_logo_opt1.svg`: Original `> LB` R-console prompt + sigmoid calibration curve logo (`viewBox="0 0 84 48"`, `width="63" height="36"`) styled in `#131B24` ink and `#1B4D7E` blue for the white navbar.
  - `img/favicon.svg`: Clean `#1B4D7E` square (`rx="4"`) with crisp white sans-serif `LB`.
  - `404.qmd` & `license/index.qmd`: Restyled in Editorial Academic Blue (`4{NA}4` R joke + MIT code / content copyright / acknowledgements).

---

## 10. Variables (`_variables.yml`) & Sync Skill (`.agents/skills/sync-website/`)

- `_variables.yml` stores `last_updated` (manually maintained, preserved by `sync-publications.ts`) alongside auto-synced OpenAlex & collaboration metrics (`pub_count`, `total_citations`, `career_citations`, `h_index`, `collab_institutions`, `collab_countries`, `collab_continents`, `from_year`, `last_synced`, `sync_source`).
- `.agents/skills/sync-website/` (`SKILL.md`, `references/source-mapping.md`, `scripts/detect_changes.R`, `scripts/verify_site.R`) detects tracked/untracked/gitignored changes, validates all 10 `_site/` invariants (including collaboration map coordinates/origin and rendered publication entries), and stops before `git commit` / `quarto publish gh-pages` for review. Keep all skill files in sync with `MAINTENANCE.md` and `AGENTS.md` after every change.
