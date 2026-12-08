#!/usr/bin/env Rscript
# Verify all built outputs in _site/ against key structural and data invariants.

suppressPackageStartupMessages({
  library(jsonlite)
  library(xml2)
})

if (!file.exists("_quarto.yml")) {
  stop("Run verify_site.R from the website repository root (containing _quarto.yml).")
}

results <- list()
record_check <- function(name, ok, detail = "") {
  results[[length(results) + 1L]] <<- list(name = name, ok = isTRUE(ok), detail = detail)
}

# 1. Required built files exist and are non-empty
req_files <- c(
  "_site/index.html",
  "_site/projects/projects-page.html",
  "_site/speaking/speaking-page.html",
  "_site/Publications/publications-page.html",
  "_site/software/software-page.html",
  "_site/cv/cv-page.html",
  "_site/cv/cv.pdf",
  "_site/404.html",
  "_site/license/index.html",
  "_site/html/editorial.css",
  "_site/html/landing_page_styles.css",
  "_site/html/projects.css",
  "_site/html/timeline.css",
  "_site/html/software.css",
  "_site/assets/vendor/d3.min.js",
  "_site/assets/vendor/topojson-client.min.js",
  "_site/assets/vendor/countries-50m.js",
  "_site/assets/collab-map.js",
  "_site/assets/talks-map.js",
  "_site/data/collaborations-data.js",
  "_site/data/collaborations.json"
)
missing_req <- req_files[!file.exists(req_files) | file.info(req_files)$size <= 0]
record_check(
  "Built files non-empty",
  length(missing_req) == 0,
  if (length(missing_req) == 0) sprintf("%d files OK", length(req_files)) else paste("Missing/empty:", paste(missing_req, collapse = ", "))
)

# 2. _quarto.yml invariants
qy <- paste(readLines("_quarto.yml", encoding = "UTF-8", warn = FALSE), collapse = "\n")
has_search_false <- grepl("search:\\s*false", qy)
has_html_css_res <- grepl('html/\\*\\.css', qy)
has_prerender    <- grepl("scripts/sync-publications\\.ts", qy)
record_check(
  "_quarto.yml invariants",
  has_search_false && has_html_css_res && has_prerender,
  sprintf("search:false=%s, html/*.css=%s, pre-render=%s", has_search_false, has_html_css_res, has_prerender)
)

# 3. CSS cache-busting query strings present on all 4 custom-styled pages
css_links <- list(
  c("_site/index.html",                     "html/landing_page_styles\\.css\\?v="),
  c("_site/projects/projects-page.html",    "../html/projects\\.css\\?v="),
  c("_site/speaking/speaking-page.html",    "../html/timeline\\.css\\?v="),
  c("_site/software/software-page.html",    "../html/software\\.css\\?v=")
)
bad_css_links <- character(0)
for (pair in css_links) {
  if (!file.exists(pair[1])) { bad_css_links <- c(bad_css_links, pair[1]); next }
  txt <- paste(readLines(pair[1], encoding = "UTF-8", warn = FALSE), collapse = "\n")
  if (!grepl(pair[2], txt, perl = TRUE)) bad_css_links <- c(bad_css_links, pair[1])
}
record_check(
  "CSS ?v= cache-busting links",
  length(bad_css_links) == 0,
  if (length(bad_css_links) == 0) "All 4 pages OK" else paste("Missing ?v= in:", paste(bad_css_links, collapse = ", "))
)

# 4. Pandoc 4-space escaped HTML regression check
r_pages <- c(
  "_site/projects/projects-page.html",
  "_site/speaking/speaking-page.html",
  "_site/software/software-page.html",
  "_site/cv/cv-page.html"
)
escaped_hits <- character(0)
for (pg in r_pages) {
  if (!file.exists(pg)) next
  txt <- paste(readLines(pg, encoding = "UTF-8", warn = FALSE), collapse = "\n")
  if (grepl("&lt;div class=&quot;(proj|tl|sw|cv)-", txt, perl = TRUE)) {
    escaped_hits <- c(escaped_hits, pg)
  }
}
record_check(
  "Zero Pandoc escaped R-HTML",
  length(escaped_hits) == 0,
  if (length(escaped_hits) == 0) "Clean" else paste("Escaped tags in:", paste(escaped_hits, collapse = ", "))
)

# 5. Landing page masthead, CTAs, LOESS canvas & hero CSS rules
if (file.exists("_site/index.html") && file.exists("_site/html/landing_page_styles.css")) {
  idx_txt <- paste(readLines("_site/index.html", encoding = "UTF-8", warn = FALSE), collapse = "\n")
  lps_txt <- paste(readLines("_site/html/landing_page_styles.css", encoding = "UTF-8", warn = FALSE), collapse = "\n")
  ok_idx <- grepl("hero-masthead", idx_txt, fixed = TRUE) &&
            grepl("hero-canvas", idx_txt, fixed = TRUE) &&
            grepl("random-btn", idx_txt, fixed = TRUE) &&
            grepl("hero_cta", idx_txt, fixed = TRUE) &&
            grepl("hero_btn_primary", idx_txt, fixed = TRUE) &&
            grepl("projects/projects-page\\.html", idx_txt) &&
            grepl("Publications/publications-page\\.html", idx_txt) &&
            grepl("cv/cv\\.pdf", idx_txt) &&
            grepl("mailto:lasai\\.barrenadataleb@kuleuven\\.be", idx_txt) &&
            grepl("\\.hero_cta", lps_txt) &&
            grepl("\\.hero_btn_primary", lps_txt)
  record_check("Landing page CTA & LOESS", ok_idx, if (ok_idx) "Editorial masthead, CTAs & LOESS OK" else "Missing CTA, LOESS, or CSS rule")
} else {
  record_check("Landing page CTA & LOESS", FALSE, "Missing index.html or landing_page_styles.css")
}

# 6. Projects page structure
if (file.exists("_site/projects/projects-page.html")) {
  prj_txt <- paste(readLines("_site/projects/projects-page.html", encoding = "UTF-8", warn = FALSE), collapse = "\n")
  ok_prj <- grepl("proj-honours-grid", prj_txt, fixed = TRUE) &&
            grepl("proj-laurel-pill", prj_txt, fixed = TRUE) &&
            grepl("proj-grid", prj_txt, fixed = TRUE)
  record_check("Projects honours & grid", ok_prj, if (ok_prj) "Honours, laurel pill & grid OK" else "Missing projects grid elements")
}

# 7. Talks page JSON coordinates & timeline cards
extract_js_json <- function(lines, varname) {
  line <- lines[grepl(paste0("^(?:const|var)\\s+", varname, "\\s*=\\s*"), lines, perl = TRUE)][1]
  if (is.na(line)) return(NULL)
  json_str <- sub(paste0("^(?:const|var)\\s+", varname, "\\s*=\\s*"), "", line, perl = TRUE)
  json_str <- sub(";\\s*$", "", json_str, perl = TRUE)
  tryCatch(fromJSON(json_str, simplifyVector = FALSE), error = function(e) NULL)
}

if (file.exists("_site/speaking/speaking-page.html")) {
  spk_lines <- readLines("_site/speaking/speaking-page.html", encoding = "UTF-8", warn = FALSE)
  spk_txt   <- paste(spk_lines, collapse = "\n")
  confs_js  <- extract_js_json(spk_lines, "conferenceData")
  unis_js   <- extract_js_json(spk_lines, "universityData")
  valid_coords <- function(arr) {
    is.list(arr) && length(arr) > 0 && all(vapply(arr, function(x) {
      lon_val <- if (!is.null(x$long)) x$long else x$lng
      !is.null(x$lat) && !is.null(lon_val) && is.numeric(x$lat) && is.numeric(lon_val)
    }, logical(1)))
  }
  ok_spk <- valid_coords(confs_js) && valid_coords(unis_js) &&
            grepl("talks-map-canvas", spk_txt, fixed = TRUE) &&
            grepl("tl-entry", spk_txt, fixed = TRUE)
  record_check(
    "Talks map & timeline",
    ok_spk,
    sprintf("confs=%d, unis=%d", if (is.list(confs_js)) length(confs_js) else 0L, if (is.list(unis_js)) length(unis_js) else 0L)
  )
}

# 8. Publications collaboration map & editorial bibliography consistency
if (file.exists("_site/Publications/publications-page.html") && file.exists("_site/data/collaborations.json")) {
  pub_txt <- paste(readLines("_site/Publications/publications-page.html", encoding = "UTF-8", warn = FALSE), collapse = "\n")
  pub_doc <- read_html(pub_txt)
  entries <- xml_find_all(pub_doc, '//article[contains(@class, "pub-entry")]')
  collab  <- fromJSON("_site/data/collaborations.json", simplifyVector = FALSE)
  partners <- collab$partners

  has_controls <- grepl("listing-researcher-publications-sort", pub_txt, fixed = TRUE) &&
                  grepl("pub-export-bib", pub_txt, fixed = TRUE) &&
                  grepl("collab-map-canvas", pub_txt, fixed = TRUE) &&
                  grepl("collab-filter-select", pub_txt, fixed = TRUE) &&
                  grepl("pub-cite-btn", pub_txt, fixed = TRUE)

  map_ok <- FALSE
  all_authored <- FALSE
  if (is.list(partners) && length(partners) > 0 && length(entries) > 0) {
    origin_ok <- is.list(collab$origin) && identical(collab$origin$city, "Leuven") &&
                 is.numeric(collab$origin$lat) && is.numeric(collab$origin$lon)
    coords_ok <- all(vapply(partners, function(p) {
      is.numeric(p$lat) && is.numeric(p$lon) && is.numeric(p$papers) && p$papers >= 1
    }, logical(1)))
    map_ok <- origin_ok && coords_ok && is.numeric(collab$total_countries) && collab$total_countries > 0
    all_authored <- all(vapply(entries, function(e) {
      grepl("barre[nñ]ada", xml_attr(e, "data-authors"), ignore.case = TRUE)
    }, logical(1)))
  }

  ok_pub <- has_controls && map_ok && all_authored
  record_check(
    "Publications map & list",
    ok_pub,
    sprintf("hubs=%d, countries=%s, pubs=%d, controls=%s, map=%s",
            if (is.list(partners)) length(partners) else 0L,
            if (!is.null(collab$total_countries)) collab$total_countries else "NA",
            length(entries),
            has_controls, map_ok)
  )
} else {
  record_check("Publications map & list", FALSE, "Missing publications-page.html or collaborations.json")
}

# 9. Software page sections
if (file.exists("_site/software/software-page.html")) {
  sw_txt <- paste(readLines("_site/software/software-page.html", encoding = "UTF-8", warn = FALSE), collapse = "\n")
  ok_sw <- grepl("window.GITHUB_BUILD_CACHE", sw_txt, fixed = TRUE) &&
           grepl("gitlab-grid", sw_txt, fixed = TRUE) &&
           grepl("sw-card-osf", sw_txt, fixed = TRUE)
  record_check("Software GH/GL/OSF grids", ok_sw, if (ok_sw) "All 3 sections OK" else "Missing GH cache, GL grid, or OSF cards")
}

# 10. CV HTML & PDF sync
if (file.exists("_site/cv/cv-page.html") && file.exists("_site/cv/cv.pdf") && file.info("_site/cv/cv.pdf")$size > 0) {
  cv_txt <- paste(readLines("_site/cv/cv-page.html", encoding = "UTF-8", warn = FALSE), collapse = "\n")
  pdf_sync_ok <- TRUE
  sync_note <- "_site/cv/cv.pdf present"
  if (file.exists("cv/cv.pdf")) {
    h_src <- unname(tools::md5sum("cv/cv.pdf"))
    h_out <- unname(tools::md5sum("_site/cv/cv.pdf"))
    pdf_sync_ok <- identical(h_src, h_out)
    sync_note <- sprintf("cv.pdf md5 match=%s", pdf_sync_ok)
  }
  ok_cv <- grepl('id="refs"', cv_txt, fixed = TRUE) &&
           grepl("cv-conf-title", cv_txt, fixed = TRUE) &&
           grepl("cv.pdf", cv_txt, fixed = TRUE) &&
           grepl("Clinical Prediction Model Researcher", cv_txt, fixed = TRUE) &&
           grepl("Scientific Memberships and Service", cv_txt, fixed = TRUE) &&
           grepl("STRATOS", cv_txt, fixed = TRUE) &&
           grepl("ISCB Early Career Biostatisticians Committee", cv_txt, fixed = TRUE) &&
           grepl("FEPS Young Academics Network (YAN) Fellow", cv_txt, fixed = TRUE) &&
           grepl("Associate Editor", cv_txt, fixed = TRUE) &&
           grepl("Diagnostic and Prognostic Research", cv_txt, fixed = TRUE) &&
           pdf_sync_ok
  record_check("CV HTML & PDF sync", ok_cv, if (ok_cv) sprintf("HTML refs, talks, scientific service & %s OK", sync_note) else sync_note)
} else {
  record_check("CV HTML & PDF sync", FALSE, "Missing _site/cv/cv-page.html or _site/cv/cv.pdf")
}

# Print summary
cat("========================================================================\n")
cat("SITE VERIFICATION REPORT\n")
cat("========================================================================\n")
n_fail <- 0L
for (r in results) {
  tag <- if (r$ok) "PASS" else "FAIL"
  if (!r$ok) n_fail <- n_fail + 1L
  cat(sprintf("[%s] %-28s | %s\n", tag, r$name, r$detail))
}
cat("------------------------------------------------------------------------\n")
cat(sprintf("Summary: %d passed, %d failed\n", length(results) - n_fail, n_fail))
quit(status = if (n_fail > 0L) 1L else 0L)
