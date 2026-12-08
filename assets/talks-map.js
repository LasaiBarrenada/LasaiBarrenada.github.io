/**
 * Editorial Conference & Travel Map — Lasai Barreñada
 * Interactive D3/TopoJSON vector map powered by speaking/conferences.xlsx + geocache.csv:
 *   - 50m Natural Earth coastlines in Editorial Academic Blue
 *   - World, Europe & North America projections + button/drag zoom & pan (wheel disabled)
 *   - Terracotta conference city hubs + slate-blue affiliated institution markers
 *   - Bidirectional linking with the presentation timeline below
 */
(function () {
  const WIDTH = 960;
  const HEIGHT = 460;

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildArcPath(x1, y1, x2, y2, viewMode) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return `M${x1},${y1} L${x2},${y2}`;

    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const curvature =
      viewMode === "world" ? Math.min(dist * 0.22, 68) : Math.min(dist * 0.24, 42);

    let nx = -dy / dist;
    let ny = dx / dist;
    if (ny > 0.15) {
      nx = -nx;
      ny = -ny;
    }

    const cx = mx + nx * curvature;
    const cy = my + ny * curvature;
    return `M${x1.toFixed(1)},${y1.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
  }

  function normType(rawType) {
    if (!rawType) return "upcoming";
    if (/oral/i.test(String(rawType))) return "talk";
    return "poster";
  }

  function typeLabel(kind) {
    if (kind === "talk") return "Talk";
    if (kind === "poster") return "Poster";
    return "Upcoming";
  }

  function initTalksMap() {
    const container = document.getElementById("talks-map-canvas");
    if (!container) return;

    const worldAtlas = window.__WORLD_ATLAS_50M__ || window.__WORLD_ATLAS_110M__;
    const confList = Array.isArray(window.conferenceData) ? window.conferenceData : [];
    const uniList = Array.isArray(window.universityData) ? window.universityData : [];

    if (!window.d3 || !window.topojson || !worldAtlas || confList.length === 0) {
      container.innerHTML =
        '<div class="collab-map-fallback">Conference map data is currently unavailable.</div>';
      return;
    }

    const d3 = window.d3;
    const topojson = window.topojson;

    const allCountries = topojson.feature(worldAtlas, worldAtlas.objects.countries);
    const landFeatures = {
      type: "FeatureCollection",
      features: allCountries.features.filter((f) => String(f.id).padStart(3, "0") !== "010"),
    };
    const bordersMesh = topojson.mesh(
      worldAtlas,
      worldAtlas.objects.countries,
      (a, b) =>
        a !== b &&
        String(a.id).padStart(3, "0") !== "010" &&
        String(b.id).padStart(3, "0") !== "010"
    );

    // Group conferences by city
    const cityMap = new Map();
    const entryToCityId = new Map();

    for (const d of confList) {
      const city = String(d.Location || "").trim();
      const lat = Number(d.lat);
      const lon = Number(d.long);
      if (!city || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const id = `city::${city.toLowerCase()}`;
      if (!cityMap.has(id)) {
        cityMap.set(id, {
          id,
          kind: "city",
          city,
          lat,
          lon,
          entries: [],
        });
      }
      const item = {
        entry_id: d.entry_id,
        code: d.Code_Name || "",
        year: d.Year || "",
        title: d.Title || "Upcoming presentation",
        kind: normType(d.Type),
      };
      cityMap.get(id).entries.push(item);
      if (d.entry_id) entryToCityId.set(d.entry_id, id);
    }

    const allCityHubs = Array.from(cityMap.values());
    const universities = uniList
      .map((u) => ({
        id: `uni::${String(u.name || "").toLowerCase()}`,
        kind: "uni",
        name: u.name,
        role: u.name === "KU Leuven" ? "Home institution · Leuven, Belgium" : "Visiting Researcher",
        lat: Number(u.lat),
        lon: Number(u.long),
      }))
      .filter((u) => Number.isFinite(u.lat) && Number.isFinite(u.lon));

    const homeOrigin = universities.find((u) => /leuven/i.test(u.name)) || {
      lat: 50.8798,
      lon: 4.7005,
    };

    let currentView = "world";
    let typeFilter = "all"; // "all" | "talk" | "poster" | "upcoming"
    let pinnedId = null;
    let hoveredId = null;
    let currentZoomK = 1;

    const svg = d3
      .select(container)
      .html("")
      .append("svg")
      .attr("viewBox", `0 0 ${WIDTH} ${HEIGHT}`)
      .attr("class", "collab-map-svg")
      .attr("role", "img")
      .attr(
        "aria-label",
        `Interactive conference travel map showing ${confList.length} presentations across ${allCityHubs.length} cities and ${universities.length} affiliated institutions`
      );

    svg
      .append("rect")
      .attr("x", 0)
      .attr("y", 0)
      .attr("width", WIDTH)
      .attr("height", HEIGHT)
      .attr("fill", "#EFF4F8");

    const zoomRoot = svg.append("g").attr("class", "map-zoom-root");
    const mapLayer = zoomRoot.append("g").attr("class", "map-base-layer");
    const arcsLayer = zoomRoot.append("g").attr("class", "map-arcs-layer");
    const nodesLayer = zoomRoot.append("g").attr("class", "map-nodes-layer");
    const labelsLayer = zoomRoot.append("g").attr("class", "map-labels-layer");

    const frameEl = container.closest(".collab-map-frame");
    const tooltipEl = document.getElementById("talks-tooltip");
    const detailEl = document.getElementById("talks-detail");
    const quickChipsEl = document.getElementById("talks-quick-chips");
    const filterSelectEl = document.getElementById("talks-filter-select");

    const zoom = d3
      .zoom()
      .scaleExtent([1, 8])
      .translateExtent([
        [0, 0],
        [WIDTH, HEIGHT],
      ])
      .filter((event) => {
        if (event.type === "wheel") return false;
        return !event.ctrlKey && !event.button;
      })
      .on("zoom", (event) => {
        const t = event.transform;
        currentZoomK = t.k;
        zoomRoot.attr("transform", t.toString());
        applyZoomScaling(t.k);
      });

    svg.call(zoom);

    function applyZoomScaling(k) {
      const inv = 1 / Math.pow(k, 0.72);
      const borderInv = 1 / Math.pow(k, 0.85);
      mapLayer.selectAll("path.map-graticule").attr("stroke-width", 0.5 * borderInv);
      mapLayer.selectAll("path.map-country").attr("stroke-width", 0.45 * borderInv);
      mapLayer.selectAll("path.map-borders").attr("stroke-width", 0.55 * borderInv);
      labelsLayer.selectAll("text.map-label").style("font-size", `${(9.5 * inv).toFixed(2)}px`);
      labelsLayer.selectAll("text.map-label-origin").style("font-size", `${(10 * inv).toFixed(2)}px`);
      nodesLayer.selectAll("circle.uni-ring").attr("r", 8.5 * inv).attr("stroke-width", 1.2 * inv);
      nodesLayer.selectAll("circle.uni-dot").attr("r", 5.2 * inv).attr("stroke-width", 1.4 * inv);
      updateHighlight();
    }

    function showTooltip(event, htmlContent) {
      if (!tooltipEl || !frameEl) return;
      const rect = frameEl.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      tooltipEl.innerHTML = htmlContent;
      tooltipEl.classList.remove("d-none");

      const tw = tooltipEl.offsetWidth || 200;
      const th = tooltipEl.offsetHeight || 48;
      let left = x + 14;
      let top = y - th - 12;
      if (left + tw > rect.width - 10) left = x - tw - 14;
      if (left < 8) left = 8;
      if (top < 8) top = y + 16;
      tooltipEl.style.left = `${Math.round(left)}px`;
      tooltipEl.style.top = `${Math.round(top)}px`;
    }

    function hideTooltip() {
      if (tooltipEl) tooltipEl.classList.add("d-none");
    }

    function getActiveCities() {
      return allCityHubs
        .map((c) => {
          const filtered =
            typeFilter === "all" ? c.entries : c.entries.filter((e) => e.kind === typeFilter);
          return { ...c, activeEntries: filtered };
        })
        .filter((c) => c.activeEntries.length > 0)
        .sort((a, b) => b.activeEntries.length - a.activeEntries.length);
    }

    let activeCities = getActiveCities();
    let radiusScale = d3.scaleSqrt().domain([1, 4]).range([4.2, 7.6]);

    function getProjection(viewMode) {
      if (viewMode === "europe") {
        const europeBounds = {
          type: "MultiPoint",
          coordinates: [
            [-10.5, 36.0],
            [25.5, 60.5],
          ],
        };
        return d3
          .geoAzimuthalEqualArea()
          .rotate([-8.0, -48.5, 0])
          .fitExtent(
            [
              [22, 16],
              [WIDTH - 22, HEIGHT - 16],
            ],
            europeBounds
          );
      }

      if (viewMode === "north-america") {
        const naBounds = {
          type: "MultiPoint",
          coordinates: [
            [-125.0, 20.0],
            [-68.0, 50.0],
          ],
        };
        return d3
          .geoAlbers()
          .rotate([96, 0])
          .center([0, 36])
          .parallels([24, 46])
          .fitExtent(
            [
              [26, 18],
              [WIDTH - 26, HEIGHT - 18],
            ],
            naBounds
          );
      }

      return d3
        .geoNaturalEarth1()
        .fitExtent(
          [
            [12, 12],
            [WIDTH - 12, HEIGHT - 12],
          ],
          landFeatures
        );
    }

    function isInsideViewport(pt, pad = 6) {
      return (
        Array.isArray(pt) &&
        Number.isFinite(pt[0]) &&
        Number.isFinite(pt[1]) &&
        pt[0] >= pad &&
        pt[0] <= WIDTH - pad &&
        pt[1] >= pad &&
        pt[1] <= HEIGHT - pad
      );
    }

    function scrollToTimelineEntry(entryId) {
      const el = document.getElementById(entryId);
      if (!el) return;
      if (el.style.display === "none" && typeof window.filterTalks === "function") {
        const allBtn = document.querySelector(".tl-filter-btn");
        window.filterTalks("all", allBtn);
      }
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("tl-highlight");
      setTimeout(() => el.classList.remove("tl-highlight"), 2000);
    }
    window._scrollToEntry = scrollToTimelineEntry;

    function renderDetail(item) {
      if (!detailEl) return;
      if (!item) {
        detailEl.innerHTML = `
          <div class="collab-detail-empty">
            <span>Hover any city or institution to inspect; click a marker to pin presentations and jump to the timeline.</span>
            <span class="collab-legend">
              <span class="legend-item"><span class="legend-dot legend-dot-partner"></span>Affiliated institution</span>
              <span class="legend-item"><span class="legend-dot legend-dot-origin"></span>Conference city</span>
            </span>
          </div>
        `;
        return;
      }

      if (item.kind === "uni") {
        detailEl.innerHTML = `
          <div class="collab-detail-card">
            <div class="collab-detail-head">
              <div>
                <div class="collab-detail-title">${escapeHtml(item.name)}</div>
                <div class="collab-detail-loc">${escapeHtml(item.role)}</div>
              </div>
              <div class="collab-detail-right">
                <span class="collab-detail-count">Affiliated institution</span>
                ${pinnedId === item.id ? '<button type="button" class="collab-unpin-btn" id="talks-clear-pin">Reset</button>' : ""}
              </div>
            </div>
          </div>
        `;
      } else {
        const count = item.activeEntries.length;
        const word = count === 1 ? "presentation" : "presentations";
        const rows = item.activeEntries
          .map((e) => {
            const lbl = typeLabel(e.kind);
            return `<li>
              <span class="collab-paper-year">${escapeHtml(e.year)}</span>
              <span class="talks-detail-type">${escapeHtml(lbl)}</span>
              <strong>${escapeHtml(e.code)}</strong> &mdash; ${escapeHtml(e.title)}
              ${e.entry_id ? `<button type="button" class="talks-jump-btn" data-jump-entry="${escapeHtml(e.entry_id)}">Show in timeline &darr;</button>` : ""}
            </li>`;
          })
          .join("");

        detailEl.innerHTML = `
          <div class="collab-detail-card" style="border-left-color: var(--origin-accent);">
            <div class="collab-detail-head">
              <div>
                <div class="collab-detail-title">${escapeHtml(item.city)}</div>
                <div class="collab-detail-loc">International conference venue</div>
              </div>
              <div class="collab-detail-right">
                <span class="collab-detail-count" style="color: var(--origin-accent); background: #FAF1ED; border-color: #E8CBC0;">${count} ${word}</span>
                ${pinnedId === item.id ? '<button type="button" class="collab-unpin-btn" id="talks-clear-pin">Reset</button>' : ""}
              </div>
            </div>
            <ul class="collab-detail-papers">${rows}</ul>
          </div>
        `;
      }

      const clearBtn = document.getElementById("talks-clear-pin");
      if (clearBtn) {
        clearBtn.addEventListener("click", () => {
          pinnedId = null;
          hoveredId = null;
          updateHighlight();
        });
      }

      detailEl.querySelectorAll("[data-jump-entry]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-jump-entry");
          if (id) scrollToTimelineEntry(id);
        });
      });
    }

    function updateHighlight() {
      const activeId = hoveredId || pinnedId;
      const inv = 1 / Math.pow(currentZoomK, 0.72);

      arcsLayer.selectAll("path.collab-arc").each(function (d) {
        const isActive = activeId && d.id === activeId;
        const sel = d3.select(this);
        if (!activeId) {
          sel.attr("stroke-opacity", 0.34).attr("stroke-width", 1.1 * inv);
        } else if (isActive) {
          sel.attr("stroke-opacity", 0.9).attr("stroke-width", 2.1 * inv).raise();
        } else {
          sel.attr("stroke-opacity", 0.1).attr("stroke-width", 0.85 * inv);
        }
      });

      nodesLayer.selectAll("circle.talk-city-node").each(function (d) {
        const isActive = activeId && d.id === activeId;
        const sel = d3.select(this);
        const baseR = radiusScale(d.activeEntries.length) * inv;
        sel.attr("stroke-width", 1.2 * inv);
        if (!activeId) {
          sel.attr("fill-opacity", 0.9).attr("r", baseR);
        } else if (isActive) {
          sel.attr("fill-opacity", 1).attr("r", baseR + 2.2 * inv).raise();
        } else {
          sel.attr("fill-opacity", 0.32).attr("r", baseR);
        }
      });

      if (quickChipsEl) {
        quickChipsEl.querySelectorAll("[data-city-id]").forEach((btn) => {
          btn.classList.toggle("is-active", btn.getAttribute("data-city-id") === activeId);
        });
      }

      let activeItem = null;
      if (activeId) {
        activeItem =
          activeCities.find((c) => c.id === activeId) ||
          universities.find((u) => u.id === activeId) ||
          null;
      }
      renderDetail(activeItem);
    }

    function updateQuickChips() {
      if (!quickChipsEl) return;
      const topCities = activeCities.slice(0, 10);
      quickChipsEl.innerHTML = topCities
        .map(
          (c) =>
            `<button type="button" class="collab-quick-chip" data-city-id="${escapeHtml(c.id)}">${escapeHtml(c.city)} <span class="collab-quick-count">${c.activeEntries.length}</span></button>`
        )
        .join("");

      quickChipsEl.querySelectorAll("[data-city-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-city-id");
          pinnedId = pinnedId === id ? null : id;
          hoveredId = null;
          updateHighlight();
        });
      });
    }

    function renderMap(viewMode, resetZoom = true) {
      currentView = viewMode;
      activeCities = getActiveCities();

      if (
        pinnedId &&
        !activeCities.some((c) => c.id === pinnedId) &&
        !universities.some((u) => u.id === pinnedId)
      ) {
        pinnedId = null;
      }

      const maxEntries = d3.max(activeCities, (d) => d.activeEntries.length) || 1;
      radiusScale = d3.scaleSqrt().domain([1, Math.max(maxEntries, 2)]).range([4.2, 7.6]);

      if (resetZoom) {
        currentZoomK = 1;
        svg.call(zoom.transform, d3.zoomIdentity);
      }

      const projection = getProjection(viewMode);
      const pathGen = d3.geoPath(projection);

      mapLayer.selectAll("*").remove();
      arcsLayer.selectAll("*").remove();
      nodesLayer.selectAll("*").remove();
      labelsLayer.selectAll("*").remove();

      const graticule = d3.geoGraticule().step(viewMode === "world" ? [30, 30] : [10, 5]);
      mapLayer
        .append("path")
        .datum(graticule())
        .attr("class", "map-graticule")
        .attr("d", pathGen)
        .attr("fill", "none")
        .attr("stroke", "#DCE5EE")
        .attr("stroke-width", 0.5);

      mapLayer
        .selectAll("path.map-country")
        .data(landFeatures.features)
        .enter()
        .append("path")
        .attr("class", "map-country")
        .attr("d", pathGen)
        .attr("fill", (f) => (String(f.id).padStart(3, "0") === "056" ? "#E1EBF4" : "#E5ECF2"))
        .attr("stroke", "#C2D0DC")
        .attr("stroke-width", 0.45);

      mapLayer
        .append("path")
        .datum(bordersMesh)
        .attr("class", "map-borders")
        .attr("d", pathGen)
        .attr("fill", "none")
        .attr("stroke", "#B7C8D6")
        .attr("stroke-width", 0.55)
        .attr("pointer-events", "none");

      const originPt = projection([homeOrigin.lon, homeOrigin.lat]);
      const originVisible = isInsideViewport(originPt, 0);

      const visibleCities = activeCities
        .map((c) => ({ ...c, pt: projection([c.lon, c.lat]) }))
        .filter((c) => isInsideViewport(c.pt, 10));

      const visibleUnis = universities
        .map((u) => ({ ...u, pt: projection([u.lon, u.lat]) }))
        .filter((u) => isInsideViewport(u.pt, 10));

      if (originVisible) {
        arcsLayer
          .selectAll("path.collab-arc")
          .data(visibleCities, (d) => d.id)
          .enter()
          .append("path")
          .attr("class", "collab-arc")
          .attr("d", (d) => buildArcPath(originPt[0], originPt[1], d.pt[0], d.pt[1], viewMode))
          .attr("fill", "none")
          .attr("stroke", "#A44A2D")
          .attr("stroke-linecap", "round")
          .attr("stroke-width", 1.1)
          .attr("stroke-opacity", 0.34);
      }

      // Conference city markers (terracotta)
      nodesLayer
        .selectAll("circle.talk-city-node")
        .data(visibleCities, (d) => d.id)
        .enter()
        .append("circle")
        .attr("class", "collab-node talk-city-node")
        .attr("cx", (d) => d.pt[0])
        .attr("cy", (d) => d.pt[1])
        .attr("r", (d) => radiusScale(d.activeEntries.length))
        .attr("fill", "#A44A2D")
        .attr("fill-opacity", 0.9)
        .attr("stroke", "#EFF4F8")
        .attr("stroke-width", 1.2)
        .attr("tabindex", "0")
        .attr("role", "button")
        .attr("aria-label", (d) => `${d.city}, ${d.activeEntries.length} presentations`)
        .on("mouseenter", (event, d) => {
          hoveredId = d.id;
          updateHighlight();
          const n = d.activeEntries.length;
          showTooltip(
            event,
            `<strong>${escapeHtml(d.city)}</strong><div class="tt-sub">${n} ${n === 1 ? "presentation" : "presentations"}</div>`
          );
        })
        .on("mousemove", (event, d) => {
          const n = d.activeEntries.length;
          showTooltip(
            event,
            `<strong>${escapeHtml(d.city)}</strong><div class="tt-sub">${n} ${n === 1 ? "presentation" : "presentations"}</div>`
          );
        })
        .on("mouseleave", () => {
          hoveredId = null;
          hideTooltip();
          updateHighlight();
        })
        .on("click", (_e, d) => {
          pinnedId = pinnedId === d.id ? null : d.id;
          hoveredId = null;
          hideTooltip();
          updateHighlight();
        });

      // Affiliated institutions (slate-blue with ring)
      for (const u of visibleUnis) {
        nodesLayer
          .append("circle")
          .attr("class", "uni-ring")
          .attr("cx", u.pt[0])
          .attr("cy", u.pt[1])
          .attr("r", 8.5)
          .attr("fill", "none")
          .attr("stroke", "#1B4D7E")
          .attr("stroke-width", 1.2)
          .attr("stroke-opacity", 0.55)
          .attr("pointer-events", "none");

        nodesLayer
          .append("circle")
          .attr("class", "uni-dot")
          .attr("cx", u.pt[0])
          .attr("cy", u.pt[1])
          .attr("r", 5.2)
          .attr("fill", "#1B4D7E")
          .attr("stroke", "#EFF4F8")
          .attr("stroke-width", 1.4)
          .style("cursor", "pointer")
          .on("mouseenter", (event) => {
            hoveredId = u.id;
            updateHighlight();
            showTooltip(event, `<strong>${escapeHtml(u.name)}</strong><div class="tt-sub">${escapeHtml(u.role)}</div>`);
          })
          .on("mousemove", (event) => {
            showTooltip(event, `<strong>${escapeHtml(u.name)}</strong><div class="tt-sub">${escapeHtml(u.role)}</div>`);
          })
          .on("mouseleave", () => {
            hoveredId = null;
            hideTooltip();
            updateHighlight();
          })
          .on("click", () => {
            pinnedId = pinnedId === u.id ? null : u.id;
            hoveredId = null;
            hideTooltip();
            updateHighlight();
          });
      }

      // Collision-free labels
      const placedBoxes = [];
      const padX = viewMode === "world" ? 9 : 7;
      const padY = 5;

      function canPlaceLabel(x, y, text) {
        const w = text.length * 5.7 + 8;
        const h = 13;
        const box = { x1: x - padX, y1: y - h - padY, x2: x + w + padX, y2: y + padY };
        if (x < 8 || x + w > WIDTH - 8 || y - h < 8 || y > HEIGHT - 8) return false;
        for (const b of placedBoxes) {
          if (box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1) return false;
        }
        placedBoxes.push(box);
        return true;
      }

      function addLabel(pt, text, isUni) {
        const offsets = [
          [9, -7],
          [9, 5],
          [-text.length * 5.7 - 9, 4],
          [-text.length * 2.8, -10],
          [-text.length * 2.8, 16],
        ];
        for (const [ox, oy] of offsets) {
          const lx = pt[0] + ox;
          const ly = pt[1] + oy;
          if (canPlaceLabel(lx, ly, text)) {
            labelsLayer
              .append("text")
              .attr("x", lx)
              .attr("y", ly)
              .attr("class", isUni ? "map-label map-label-origin" : "map-label")
              .style("fill", isUni ? "#1B4D7E" : "#24303C")
              .text(text);
            return true;
          }
        }
        return false;
      }

      for (const u of visibleUnis) {
        addLabel(u.pt, u.name, true);
      }
      for (const c of visibleCities) {
        addLabel(c.pt, c.city, false);
      }

      updateQuickChips();
      updateHighlight();
    }

    // Bidirectional focus from timeline "Locate on map"
    window._focusMapEntry = function (entryId) {
      const cityId = entryToCityId.get(entryId);
      const mapEl = document.getElementById("talks-map-frame");
      if (mapEl) mapEl.scrollIntoView({ behavior: "smooth", block: "center" });
      if (cityId) {
        if (typeFilter !== "all") {
          typeFilter = "all";
          if (filterSelectEl) filterSelectEl.value = "all";
          renderMap(currentView, false);
        }
        pinnedId = cityId;
        hoveredId = null;
        updateHighlight();
      }
    };

    document.querySelectorAll("[data-talks-map-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const view = btn.getAttribute("data-talks-map-view") || "world";
        if (view === currentView) return;
        document.querySelectorAll("[data-talks-map-view]").forEach((b) => {
          const active = b.getAttribute("data-talks-map-view") === view;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", active ? "true" : "false");
        });
        renderMap(view, true);
      });
    });

    if (filterSelectEl) {
      filterSelectEl.addEventListener("change", () => {
        typeFilter = filterSelectEl.value || "all";
        hoveredId = null;
        hideTooltip();
        renderMap(currentView, false);
      });
    }

    const zoomInBtn = document.getElementById("talks-zoom-in");
    const zoomOutBtn = document.getElementById("talks-zoom-out");
    const zoomResetBtn = document.getElementById("talks-zoom-reset");

    if (zoomInBtn) zoomInBtn.addEventListener("click", () => svg.transition().duration(240).call(zoom.scaleBy, 1.55));
    if (zoomOutBtn) zoomOutBtn.addEventListener("click", () => svg.transition().duration(240).call(zoom.scaleBy, 1 / 1.55));
    if (zoomResetBtn) zoomResetBtn.addEventListener("click", () => svg.transition().duration(260).call(zoom.transform, d3.zoomIdentity));

    renderMap("world", true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initTalksMap);
  } else {
    initTalksMap();
  }
})();
