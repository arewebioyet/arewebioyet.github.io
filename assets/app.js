/* ==========================================================================
   Are we bio yet? — Interactive Catalog Application
   ========================================================================== */

const state = {
  data: null,
  tab: "catalog",
  layout: "cards",
  q: "",
  domain: "all",
  origin: "all",
  kind: "all",
  status: "all",
  completeness: "all",
  activity: "all",
  sort: "relevance",
  rewriteQ: "",
  pageSize: 60,
  visibleCount: 60,
  selectedId: null,
};

const KIND_LABELS = {
  tool: "CLI Tool",
  library: "Library",
  both: "Lib + CLI",
  bindings: "Rust + Py/R",
};

const STATUS_LABELS = {
  production: "Production",
  usable: "Usable / Beta",
  experimental: "Experimental",
  archived: "Archived",
};

const COMPLETENESS_LABELS = {
  4: "Complete",
  3: "Substantial",
  2: "Partial",
  1: "Early",
};

const ACTIVITY_LABELS = {
  very_active: "Very Active",
  active: "Active",
  maintained: "Maintained",
  dormant: "Dormant",
  archived: "Archived",
};

const READINESS_COLORS = {
  "Production Ready": "var(--prod)",
  "Mature": "var(--usable)",
  "Rapidly Growing": "var(--bio)",
  "Emerging": "var(--exp)",
};

const LANG_COLORS = {
  Rust: "#dea584",
  Python: "#3572A5",
  C: "#555555",
  "C++": "#f34b7d",
  Shell: "#89e051",
  JavaScript: "#f1e05a",
  TypeScript: "#3178c6",
  R: "#198CE7",
  WebAssembly: "#654ff0",
  Other: "#94a3b8",
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtNum(n) {
  if (n == null || n === 0) return "0";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 10_000) return Math.round(n / 1000) + "k";
  if (n >= 1_000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
  return n.toLocaleString();
}

function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function daysAgoLabel(iso, refIso) {
  if (!iso) return "Unknown";
  const ref = refIso ? new Date(refIso) : new Date();
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "Unknown";
  const days = Math.max(0, Math.floor((ref - d) / 86400000));
  if (days === 0) return "today";
  if (days === 1) return "1d ago";
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  const yrs = (days / 365).toFixed(1).replace(/\.0$/, "");
  return `${yrs}y ago`;
}

function completenessMeterHtml(level, showLabel = false) {
  const n = Math.max(1, Math.min(4, Number(level) || 2));
  let bars = "";
  for (let i = 1; i <= 4; i++) {
    bars += `<span class="meter-bar ${i <= n ? `filled-${n}` : ""}"></span>`;
  }
  const label = COMPLETENESS_LABELS[n] || "";
  return `<span class="completeness-meter" title="Completeness: ${label} (${n}/4)">
    <span class="meter-bars">${bars}</span>
    ${showLabel ? `<span>${label}</span>` : ""}
  </span>`;
}

function originBadgeHtml(p) {
  if (p.origin === "rewrite") {
    const targets = (p.replaces || []).slice(0, 2).join(", ");
    const suffix = (p.replaces || []).length > 2 ? " +" : "";
    const text = targets ? `Rewrite of ${targets}${suffix}` : "Rust Rewrite";
    return `<span class="badge badge-rewrite" title="${esc(p.rewrite_note || text)}">↻ ${esc(text)}</span>`;
  }
  return `<span class="badge badge-native">🦀 New in Rust</span>`;
}

function statusBadgeHtml(status) {
  const label = STATUS_LABELS[status] || status;
  return `<span class="badge badge-status-${esc(status)}">${esc(label)}</span>`;
}

function activityPillHtml(p) {
  const label = ACTIVITY_LABELS[p.activity] || p.activity;
  const ago = daysAgoLabel(p.last_activity_at, state.data?.generated_at);
  return `<span class="activity-pill" title="Last activity: ${fmtDate(p.last_activity_at)} (${ago})">
    <span class="act-dot act-${esc(p.activity)}"></span>
    ${esc(label)}
  </span>`;
}

/* ---------- Theme Handling ---------- */
function initTheme() {
  const syncIcons = () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    $("#theme-icon-sun").style.display = isDark ? "block" : "none";
    $("#theme-icon-moon").style.display = isDark ? "none" : "block";
  };
  syncIcons();
  $("#theme-toggle").addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (isDark) {
      document.documentElement.removeAttribute("data-theme");
      localStorage.setItem("awby-theme", "light");
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      localStorage.setItem("awby-theme", "dark");
    }
    syncIcons();
  });
}

/* ---------- URL State Sync ---------- */
function readUrlState() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("tab")) state.tab = params.get("tab");
  if (params.get("layout")) state.layout = params.get("layout");
  if (params.get("q")) state.q = params.get("q");
  if (params.get("domain")) state.domain = params.get("domain");
  if (params.get("origin")) state.origin = params.get("origin");
  if (params.get("kind")) state.kind = params.get("kind");
  if (params.get("status")) state.status = params.get("status");
  if (params.get("completeness")) state.completeness = params.get("completeness");
  if (params.get("activity")) state.activity = params.get("activity");
  if (params.get("sort")) state.sort = params.get("sort");
  if (params.get("project")) state.selectedId = params.get("project");
}

function writeUrlState() {
  const params = new URLSearchParams();
  if (state.tab !== "catalog") params.set("tab", state.tab);
  if (state.layout !== "cards") params.set("layout", state.layout);
  if (state.q) params.set("q", state.q);
  if (state.domain !== "all") params.set("domain", state.domain);
  if (state.origin !== "all") params.set("origin", state.origin);
  if (state.kind !== "all") params.set("kind", state.kind);
  if (state.status !== "all") params.set("status", state.status);
  if (state.completeness !== "all") params.set("completeness", state.completeness);
  if (state.activity !== "all") params.set("activity", state.activity);
  if (state.sort !== "relevance") params.set("sort", state.sort);
  if (state.selectedId) params.set("project", state.selectedId);
  const qs = params.toString();
  const next = qs ? `?${qs}` : window.location.pathname;
  window.history.replaceState(null, "", next);
}

/* ---------- Filtering & Sorting ---------- */
function getFilteredProjects() {
  const q = state.q.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const projects = state.data.projects;

  const filtered = projects.filter((p) => {
    if (state.domain !== "all" && p.domain !== state.domain && !(p.secondary_domains || []).includes(state.domain)) {
      return false;
    }
    if (state.origin !== "all" && p.origin !== state.origin) return false;
    if (state.kind !== "all" && p.kind !== state.kind) return false;
    if (state.status !== "all" && p.status !== state.status) return false;
    if (state.completeness !== "all" && String(p.completeness) !== state.completeness) return false;
    if (state.activity !== "all" && p.activity !== state.activity) return false;

    if (tokens.length > 0) {
      const hay = p._search;
      for (const t of tokens) {
        if (!hay.includes(t)) return false;
      }
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (state.sort) {
      case "stars":
        return (b.stars || 0) - (a.stars || 0) || (b.downloads || 0) - (a.downloads || 0);
      case "downloads":
        return (b.downloads || 0) - (a.downloads || 0) || (b.stars || 0) - (a.stars || 0);
      case "recent":
        return (b.last_activity_at || "").localeCompare(a.last_activity_at || "");
      case "completeness":
        return (b.completeness || 0) - (a.completeness || 0) || (b.stars || 0) - (a.stars || 0);
      case "name":
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      case "relevance":
      default:
        return (b.impact_score || 0) - (a.impact_score || 0);
    }
  });
  return sorted;
}

/* ---------- Rendering: Hero & KPIs ---------- */
function renderHero() {
  const { projects, domains, generated_at } = state.data;
  $("#last-updated-date").textContent = fmtDate(generated_at);

  const total = projects.length;
  const tools = projects.filter((p) => p.kind === "tool").length;
  const libs = projects.filter((p) => p.kind === "library").length;
  const both = projects.filter((p) => p.kind === "both" || p.kind === "bindings").length;

  const prod = projects.filter((p) => p.status === "production").length;
  const usable = projects.filter((p) => p.status === "usable").length;
  const exp = projects.filter((p) => p.status === "experimental").length;

  const rewrites = projects.filter((p) => p.origin === "rewrite").length;
  const native = total - rewrites;

  const veryActive = projects.filter((p) => p.activity === "very_active").length;
  const active12 = projects.filter((p) => p.activity === "very_active" || p.activity === "active").length;

  $("#tab-count-catalog").textContent = total;
  $("#tab-count-rewrites").textContent = rewrites;
  $("#tab-count-domains").textContent = domains.length;

  $("#kpi-total").textContent = total.toLocaleString();
  $("#kpi-total-sub").textContent = `${tools} CLI · ${libs} crates · ${both} hybrid/bindings`;
  $("#kpi-kind-bar").innerHTML = `
    <span style="width:${(tools / total) * 100}%; background:var(--rust)"></span>
    <span style="width:${(libs / total) * 100}%; background:var(--bio)"></span>
    <span style="width:${(both / total) * 100}%; background:var(--usable)"></span>`;

  $("#kpi-prod").textContent = `${prod}`;
  $("#kpi-prod-sub").textContent = `${Math.round((prod / total) * 100)}% production · ${usable} usable`;
  $("#kpi-status-bar").innerHTML = `
    <span style="width:${(prod / total) * 100}%; background:var(--prod)"></span>
    <span style="width:${(usable / total) * 100}%; background:var(--usable)"></span>
    <span style="width:${(exp / total) * 100}%; background:var(--exp)"></span>`;

  $("#kpi-origin").textContent = `${native} / ${rewrites}`;
  $("#kpi-origin-sub").textContent = `${native} new in Rust · ${rewrites} Rust rewrites`;
  $("#kpi-origin-bar").innerHTML = `
    <span style="width:${(native / total) * 100}%; background:var(--rust)"></span>
    <span style="width:${(rewrites / total) * 100}%; background:var(--rewrite)"></span>`;

  $("#kpi-active").textContent = `${Math.round((active12 / total) * 100)}%`;
  $("#kpi-active-sub").textContent = `${veryActive} very active (≤3m) · ${active12} in ≤12m`;
  $("#kpi-activity-bar").innerHTML = `
    <span style="width:${(veryActive / total) * 100}%; background:var(--act-very)"></span>
    <span style="width:${((active12 - veryActive) / total) * 100}%; background:var(--act-active)"></span>`;
}

/* ---------- Rendering: Domain Strip ---------- */
function renderDomainStrip() {
  const { domains, projects } = state.data;
  const counts = {};
  for (const p of projects) {
    counts[p.domain] = (counts[p.domain] || 0) + 1;
    for (const sd of p.secondary_domains || []) {
      if (sd !== p.domain) counts[sd] = (counts[sd] || 0) + 1;
    }
  }

  let html = `<button class="domain-chip ${state.domain === "all" ? "active" : ""}" data-domain="all">
    <div class="domain-chip-top">
      <span class="domain-chip-name">All Domains</span>
      <span class="domain-chip-count">${projects.length}</span>
    </div>
    <span class="domain-chip-readiness" style="color:var(--rust);">Full Ecosystem</span>
  </button>`;

  for (const d of domains) {
    const cnt = counts[d.id] || 0;
    const col = READINESS_COLORS[d.readiness] || "var(--text-muted)";
    html += `<button class="domain-chip ${state.domain === d.id ? "active" : ""}" data-domain="${esc(d.id)}">
      <div class="domain-chip-top">
        <span class="domain-chip-name">${esc(d.short_name || d.name)}</span>
        <span class="domain-chip-count">${cnt}</span>
      </div>
      <span class="domain-chip-readiness" style="color:${col};">● ${esc(d.readiness)}</span>
    </button>`;
  }

  const strip = $("#domain-strip");
  strip.innerHTML = html;
  strip.querySelectorAll(".domain-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.domain = btn.dataset.domain;
      state.visibleCount = state.pageSize;
      renderAll();
    });
  });
}

/* ---------- Rendering: Active Filter Pills ---------- */
function renderActiveFilters(filteredCount) {
  const total = state.data.projects.length;
  $("#results-count").innerHTML = `Showing <strong>${filteredCount.toLocaleString()}</strong> of ${total.toLocaleString()} projects`;

  const pills = [];
  if (state.domain !== "all") {
    const dom = state.data.domains.find((d) => d.id === state.domain);
    pills.push({ key: "domain", label: `Domain: ${dom ? dom.name : state.domain}` });
  }
  if (state.origin !== "all") {
    pills.push({ key: "origin", label: state.origin === "rewrite" ? "Origin: Rust Rewrites" : "Origin: New in Rust" });
  }
  if (state.kind !== "all") pills.push({ key: "kind", label: `Type: ${KIND_LABELS[state.kind]}` });
  if (state.status !== "all") pills.push({ key: "status", label: `Status: ${STATUS_LABELS[state.status]}` });
  if (state.completeness !== "all") pills.push({ key: "completeness", label: `Completeness: ${COMPLETENESS_LABELS[state.completeness]}` });
  if (state.activity !== "all") pills.push({ key: "activity", label: `Activity: ${ACTIVITY_LABELS[state.activity]}` });
  if (state.q.trim()) pills.push({ key: "q", label: `Search: "${state.q.trim()}"` });

  const container = $("#active-filters");
  if (pills.length === 0) {
    container.innerHTML = "";
    return;
  }
  container.innerHTML =
    pills
      .map((p) => `<button class="filter-pill" data-clear="${p.key}">${esc(p.label)} &times;</button>`)
      .join("") + `<button class="btn" style="padding:3px 9px; font-size:0.75rem;" id="btn-reset-filters">Reset all</button>`;

  container.querySelectorAll(".filter-pill").forEach((el) => {
    el.addEventListener("click", () => {
      const k = el.dataset.clear;
      if (k === "q") state.q = "";
      else state[k] = "all";
      state.visibleCount = state.pageSize;
      syncControlsToState();
      renderAll();
    });
  });
  $("#btn-reset-filters")?.addEventListener("click", () => {
    state.q = "";
    state.domain = "all";
    state.origin = "all";
    state.kind = "all";
    state.status = "all";
    state.completeness = "all";
    state.activity = "all";
    state.visibleCount = state.pageSize;
    syncControlsToState();
    renderAll();
  });
}

/* ---------- Rendering: Catalog Cards / Table ---------- */
function renderCatalog() {
  const filtered = getFilteredProjects();
  renderActiveFilters(filtered.length);

  const container = $("#catalog-container");
  const loadMoreWrap = $("#load-more-wrap");

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state">
      <h3 style="margin:0 0 8px;">No matching Rust bioinformatics projects</h3>
      <p style="margin:0 0 14px;">Try loosening one of the filters or searching a broader bioinformatics term.</p>
      <button class="btn" id="empty-reset">Clear all filters</button>
    </div>`;
    loadMoreWrap.style.display = "none";
    $("#empty-reset")?.addEventListener("click", () => {
      state.q = "";
      state.domain = "all";
      state.origin = "all";
      state.kind = "all";
      state.status = "all";
      state.completeness = "all";
      state.activity = "all";
      syncControlsToState();
      renderAll();
    });
    return;
  }

  const slice = filtered.slice(0, state.visibleCount);
  const domainMap = Object.fromEntries(state.data.domains.map((d) => [d.id, d.short_name || d.name]));

  if (state.layout === "cards") {
    container.innerHTML = `<div class="cards-grid">${slice
      .map((p) => {
        const subline = p.repo || (p.crate ? `crates.io/crates/${p.crate}` : "");
        const rewriteBox =
          p.origin === "rewrite" && p.rewrite_note
            ? `<div class="card-rewrite-callout"><span>↻</span><span>${esc(p.rewrite_note)}</span></div>`
            : "";
        return `<article class="project-card" data-id="${esc(p.id)}" tabindex="0">
          <div class="card-header">
            <div class="card-title-group">
              <h3 class="card-title">
                ${esc(p.name)}
                ${p.featured ? '<span title="Flagship ecosystem project" style="color:var(--rust);font-size:0.85rem;">★</span>' : ""}
              </h3>
              <div class="card-repo">${esc(subline)}</div>
            </div>
            ${statusBadgeHtml(p.status)}
          </div>

          <p class="card-desc">${esc(p.description)}</p>
          ${rewriteBox}

          <div class="card-badges">
            ${originBadgeHtml(p)}
            <span class="badge badge-kind">${esc(KIND_LABELS[p.kind] || p.kind)}</span>
            <span class="badge badge-kind">${esc(domainMap[p.domain] || p.domain)}</span>
          </div>

          <div class="card-footer">
            <div class="card-metrics">
              ${p.stars != null ? `<span class="metric-item" title="GitHub Stars">★ ${fmtNum(p.stars)}</span>` : ""}
              ${p.downloads > 0 ? `<span class="metric-item" title="crates.io Total Downloads">⬇ ${fmtNum(p.downloads)}</span>` : ""}
              ${completenessMeterHtml(p.completeness)}
            </div>
            ${activityPillHtml(p)}
          </div>
        </article>`;
      })
      .join("")}</div>`;
  } else {
    container.innerHTML = `<div class="table-wrap"><table class="catalog-table">
      <thead>
        <tr>
          <th data-sort="name">Project</th>
          <th>Domain</th>
          <th>Type</th>
          <th>Origin</th>
          <th>Status</th>
          <th data-sort="completeness">Completeness</th>
          <th data-sort="recent">Activity</th>
          <th data-sort="stars" style="text-align:right;">Stars</th>
          <th data-sort="downloads" style="text-align:right;">Downloads</th>
        </tr>
      </thead>
      <tbody>
        ${slice
          .map(
            (p) => `<tr data-id="${esc(p.id)}">
              <td>
                <div class="table-name">
                  ${esc(p.name)}
                  ${p.crate ? `<span class="mono" style="font-size:0.7rem;color:var(--text-muted);">v${esc(p.crate_version || "")}</span>` : ""}
                </div>
                <div class="table-desc">${esc(p.description)}</div>
              </td>
              <td><span class="badge badge-kind">${esc(domainMap[p.domain] || p.domain)}</span></td>
              <td><span style="font-size:0.78rem;color:var(--text-secondary);white-space:nowrap;">${esc(KIND_LABELS[p.kind] || p.kind)}</span></td>
              <td>${originBadgeHtml(p)}</td>
              <td>${statusBadgeHtml(p.status)}</td>
              <td>${completenessMeterHtml(p.completeness, false)}</td>
              <td>${activityPillHtml(p)}</td>
              <td class="mono" style="text-align:right;">${p.stars != null ? fmtNum(p.stars) : "—"}</td>
              <td class="mono" style="text-align:right;">${p.downloads > 0 ? fmtNum(p.downloads) : "—"}</td>
            </tr>`
          )
          .join("")}
      </tbody>
    </table></div>`;

    container.querySelectorAll("th[data-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        state.sort = th.dataset.sort;
        $("#sort-by").value = state.sort;
        renderCatalog();
        writeUrlState();
      });
    });
  }

  container.querySelectorAll("[data-id]").forEach((el) => {
    el.addEventListener("click", () => openDrawer(el.dataset.id));
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openDrawer(el.dataset.id);
      }
    });
  });

  if (filtered.length > state.visibleCount) {
    loadMoreWrap.style.display = "flex";
    $("#btn-load-more").textContent = `Show more (${filtered.length - state.visibleCount} remaining)`;
  } else {
    loadMoreWrap.style.display = "none";
  }
}

/* ---------- Rendering: Rust Rewrites Tab ---------- */
function renderRewrites() {
  const q = state.rewriteQ.trim().toLowerCase();
  const rewrites = state.data.projects.filter((p) => p.origin === "rewrite");

  // Group by legacy tool name
  const groups = new Map();
  for (const p of rewrites) {
    const targets = p.replaces && p.replaces.length > 0 ? p.replaces : ["Classic Bioinformatics Tool"];
    for (const t of targets) {
      if (!groups.has(t)) groups.set(t, []);
      groups.get(t).push(p);
    }
  }

  let entries = Array.from(groups.entries()).map(([legacy, list]) => {
    list.sort((a, b) => (b.stars || 0) - (a.stars || 0));
    const maxStars = Math.max(...list.map((x) => x.stars || 0));
    return { legacy, list, maxStars };
  });

  if (q) {
    entries = entries.filter(
      (g) =>
        g.legacy.toLowerCase().includes(q) ||
        g.list.some(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.description || "").toLowerCase().includes(q) ||
            (p.rewrite_note || "").toLowerCase().includes(q)
        )
    );
  }

  entries.sort((a, b) => b.maxStars - a.maxStars || a.legacy.localeCompare(b.legacy));

  const grid = $("#rewrites-grid");
  if (entries.length === 0) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">No matching rewrites found.</div>`;
    return;
  }

  grid.innerHTML = entries
    .map(
      ({ legacy, list }) => `<div class="rewrite-card">
        <div class="rewrite-header">
          <div>
            <div class="legacy-name">${esc(legacy)}</div>
            <div class="legacy-meta">${list.length} Rust ${list.length === 1 ? "successor / rewrite" : "successors / rewrites"}</div>
          </div>
          <span class="rewrite-arrow">→ Rust</span>
        </div>
        ${list
          .map(
            (p) => `<div class="rewrite-successor" data-id="${esc(p.id)}">
              <div class="rewrite-successor-top">
                <strong style="font-family:var(--font-display);">${esc(p.name)}</strong>
                <div style="display:flex;gap:6px;align-items:center;">
                  ${statusBadgeHtml(p.status)}
                  ${completenessMeterHtml(p.completeness)}
                </div>
              </div>
              <div style="font-size:0.81rem;color:var(--text-secondary);">${esc(p.rewrite_note || p.description)}</div>
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.75rem;color:var(--text-muted);margin-top:2px;">
                <span class="mono">★ ${fmtNum(p.stars || 0)}${p.downloads ? ` · ⬇ ${fmtNum(p.downloads)}` : ""}</span>
                ${activityPillHtml(p)}
              </div>
            </div>`
          )
          .join("")}
      </div>`
    )
    .join("");

  grid.querySelectorAll("[data-id]").forEach((el) => {
    el.addEventListener("click", () => openDrawer(el.dataset.id));
  });
}

/* ---------- Rendering: Domain Readiness Tab ---------- */
function renderReadiness() {
  const { domains, projects } = state.data;
  const grid = $("#readiness-grid");

  grid.innerHTML = domains
    .map((d) => {
      const items = projects
        .filter((p) => p.domain === d.id || (p.secondary_domains || []).includes(d.id))
        .sort((a, b) => (b.impact_score || 0) - (a.impact_score || 0));
      const prodCount = items.filter((p) => p.status === "production").length;
      const rewriteCount = items.filter((p) => p.origin === "rewrite").length;
      const activeCount = items.filter((p) => p.activity === "very_active" || p.activity === "active").length;
      const col = READINESS_COLORS[d.readiness] || "var(--text-muted)";
      const topExamples = items.slice(0, 6);

      return `<div class="readiness-card">
        <div class="readiness-top">
          <div>
            <h3 class="readiness-title">${esc(d.name)}</h3>
            <span class="mono" style="font-size:0.75rem;color:var(--text-muted);">
              ${items.length} projects · ${prodCount} production · ${rewriteCount} rewrites · ${activeCount} active
            </span>
          </div>
          <span class="badge" style="color:${col}; border-color:${col}; background:color-mix(in srgb, ${col} 12%, transparent);">
            ${esc(d.readiness)}
          </span>
        </div>
        <p class="readiness-summary">${esc(d.summary)}</p>
        ${d.gaps ? `<p style="font-size:0.8rem;color:var(--text-muted);margin:0;"><strong>Current gaps:</strong> ${esc(d.gaps)}</p>` : ""}
        <div class="readiness-examples">
          ${topExamples.map((p) => `<button class="example-pill" data-open-id="${esc(p.id)}">${esc(p.name)}</button>`).join("")}
        </div>
        <div style="margin-top:auto;padding-top:8px;">
          <button class="btn" style="width:100%;" data-jump-domain="${esc(d.id)}">
            Explore all ${items.length} ${esc(d.short_name || d.name)} projects →
          </button>
        </div>
      </div>`;
    })
    .join("");

  grid.querySelectorAll("[data-open-id]").forEach((btn) => {
    btn.addEventListener("click", () => openDrawer(btn.dataset.openId));
  });
  grid.querySelectorAll("[data-jump-domain]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.domain = btn.dataset.jumpDomain;
      state.visibleCount = state.pageSize;
      switchTab("catalog");
      renderAll();
    });
  });
}

/* ---------- Detail Slide-Over Drawer ---------- */
function openDrawer(id) {
  const p = state.data.projects.find((x) => x.id === id);
  if (!p) return;
  state.selectedId = id;
  writeUrlState();

  $("#drawer-title").innerHTML = `${esc(p.name)} ${p.featured ? '<span style="color:var(--rust);">★</span>' : ""}`;
  $("#drawer-repo").textContent = p.repo || (p.crate ? `crates.io/crates/${p.crate}` : "");

  const domainObj = state.data.domains.find((d) => d.id === p.domain);
  const links = [];
  if (p.github_url) links.push(`<a class="btn btn-primary" href="${esc(p.github_url)}" target="_blank" rel="noopener">GitHub Repository ↗</a>`);
  if (p.crate) links.push(`<a class="btn" href="https://crates.io/crates/${esc(p.crate)}" target="_blank" rel="noopener">crates.io ↗</a>`);
  if (p.crate && (p.kind === "library" || p.kind === "both")) {
    links.push(`<a class="btn" href="https://docs.rs/${esc(p.crate)}" target="_blank" rel="noopener">docs.rs ↗</a>`);
  }
  if (p.homepage && p.homepage !== p.github_url) {
    links.push(`<a class="btn" href="${esc(p.homepage)}" target="_blank" rel="noopener">Homepage ↗</a>`);
  }

  let installCmd = "";
  if (p.crate) {
    if (p.kind === "library") installCmd = `cargo add ${p.crate}`;
    else installCmd = `cargo install ${p.crate}`;
  } else if (p.github_url && (p.kind === "tool" || p.kind === "both")) {
    installCmd = `cargo install --git ${p.github_url}`;
  }

  let langHtml = "";
  if (p.languages && Object.keys(p.languages).length > 0) {
    const entries = Object.entries(p.languages).sort((a, b) => b[1] - a[1]);
    langHtml = `<div>
      <h4 class="drawer-section-title">Repository Language Breakdown</h4>
      <div class="lang-bar">
        ${entries.map(([k, pct]) => `<span style="width:${pct}%;background:${LANG_COLORS[k] || LANG_COLORS.Other}" title="${esc(k)} ${pct}%"></span>`).join("")}
      </div>
      <div class="lang-legend">
        ${entries.map(([k, pct]) => `<span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${LANG_COLORS[k] || LANG_COLORS.Other};margin-right:4px;"></span>${esc(k)} <span class="mono">${pct}%</span></span>`).join("")}
      </div>
    </div>`;
  }

  const versionDisplay = p.crate_version
    ? `v${p.crate_version}`
    : p.latest_release
    ? p.latest_release
    : "—";

  $("#drawer-body").innerHTML = `
    <div style="display:flex;flex-wrap:wrap;gap:7px;align-items:center;">
      ${originBadgeHtml(p)}
      ${statusBadgeHtml(p.status)}
      <span class="badge badge-kind">${esc(KIND_LABELS[p.kind] || p.kind)}</span>
      <span class="badge badge-kind">${esc(domainObj ? domainObj.name : p.domain)}</span>
    </div>

    <p style="margin:0;font-size:0.95rem;color:var(--text);line-height:1.6;">${esc(p.description)}</p>

    ${
      p.origin === "rewrite"
        ? `<div class="card-rewrite-callout" style="padding:10px 12px;font-size:0.83rem;">
            <div>
              <strong>Rust Rewrite / Successor of: ${esc((p.replaces || []).join(", ") || "Classic tool")}</strong>
              ${p.rewrite_note ? `<div style="margin-top:3px;opacity:0.92;">${esc(p.rewrite_note)}</div>` : ""}
            </div>
          </div>`
        : ""
    }

    ${
      p.status_note
        ? `<div style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--bg);border:1px solid var(--border);font-size:0.83rem;color:var(--text-secondary);">
            <strong>Status &amp; Completeness Note:</strong> ${esc(p.status_note)}
          </div>`
        : ""
    }

    <div style="display:flex;flex-wrap:wrap;gap:8px;">
      ${links.join("")}
    </div>

    <div class="drawer-stats">
      <div class="stat-box">
        <div class="stat-box-label">GitHub Stars</div>
        <div class="stat-box-val">${p.stars != null ? p.stars.toLocaleString() : "—"}</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">crates.io Total</div>
        <div class="stat-box-val">${p.downloads > 0 ? fmtNum(p.downloads) : "—"}</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">90d Downloads</div>
        <div class="stat-box-val">${p.recent_downloads > 0 ? fmtNum(p.recent_downloads) : "—"}</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">Completeness</div>
        <div class="stat-box-val" style="font-size:0.9rem;">${completenessMeterHtml(p.completeness, true)}</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">Activity</div>
        <div class="stat-box-val" style="font-size:0.9rem;">${activityPillHtml(p)}</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">Version / License</div>
        <div class="stat-box-val" style="font-size:0.85rem;">${esc(versionDisplay)} · ${esc(p.license || "—")}</div>
      </div>
    </div>

    ${
      installCmd
        ? `<div>
            <h4 class="drawer-section-title">Quick Install / Add</h4>
            <div class="code-copy-box">
              <code id="drawer-cmd">${esc(installCmd)}</code>
              <button class="btn" style="padding:4px 9px;font-size:0.74rem;" id="btn-copy-cmd">Copy</button>
            </div>
          </div>`
        : ""
    }

    <div>
      <h4 class="drawer-section-title">Activity Timeline</h4>
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;font-size:0.82rem;color:var(--text-secondary);">
        <div>Created: <strong class="mono">${fmtDate(p.created_at)}</strong></div>
        <div>Last Activity: <strong class="mono">${fmtDate(p.last_activity_at)}</strong> (${daysAgoLabel(p.last_activity_at, state.data.generated_at)})</div>
        <div>Latest Release: <strong class="mono">${esc(p.latest_release || "None")}</strong> ${p.latest_release_at ? `(${fmtDate(p.latest_release_at)})` : ""}</div>
        <div>Forks / Issues: <strong class="mono">${p.forks ?? "—"} / ${p.open_issues ?? "—"}</strong></div>
      </div>
    </div>

    ${langHtml}

    ${
      p.tags && p.tags.length > 0
        ? `<div>
            <h4 class="drawer-section-title">Topics &amp; Tags</h4>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${p.tags.map((t) => `<button class="example-pill" data-tag-search="${esc(t)}">#${esc(t)}</button>`).join("")}
            </div>
          </div>`
        : ""
    }
  `;

  $("#btn-copy-cmd")?.addEventListener("click", () => {
    const btn = $("#btn-copy-cmd");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(installCmd).catch(() => {});
    }
    if (btn) {
      btn.textContent = "Copied!";
      setTimeout(() => {
        const b = $("#btn-copy-cmd");
        if (b) b.textContent = "Copy";
      }, 1500);
    }
  });

  $("#drawer-body").querySelectorAll("[data-tag-search]").forEach((btn) => {
    btn.addEventListener("click", () => {
      closeDrawer();
      state.q = btn.dataset.tagSearch;
      switchTab("catalog");
      syncControlsToState();
      renderAll();
    });
  });

  $("#drawer-backdrop").classList.add("open");
  $("#detail-drawer").classList.add("open");
  $("#detail-drawer").setAttribute("aria-hidden", "false");
}

function closeDrawer() {
  state.selectedId = null;
  writeUrlState();
  $("#drawer-backdrop").classList.remove("open");
  $("#detail-drawer").classList.remove("open");
  $("#detail-drawer").setAttribute("aria-hidden", "true");
}

/* ---------- Submission Builder Form ---------- */
function initSubmissionForm() {
  const domSel = $("#sub-domain");
  domSel.innerHTML = state.data.domains
    .map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`)
    .join("");

  const updatePreview = () => {
    const name = $("#sub-name").value.trim() || "my-bio-tool";
    const repo = $("#sub-repo").value.trim() || "owner/my-bio-tool";
    const crate = $("#sub-crate").value.trim() || null;
    const domain = $("#sub-domain").value;
    const kind = $("#sub-kind").value;
    const origin = $("#sub-origin").value;
    const replaces = $("#sub-replaces")
      .value.split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const [status, compStr] = $("#sub-status").value.split(":");
    const description = $("#sub-desc").value.trim() || "Concise description of the tool or library.";

    const obj = {
      id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      name,
      repo,
      ...(crate ? { crate } : {}),
      domain,
      kind,
      origin,
      ...(origin === "rewrite" && replaces.length ? { replaces } : {}),
      status,
      completeness: Number(compStr),
      description,
    };
    const jsonStr = JSON.stringify(obj, null, 2);
    $("#sub-json-preview").textContent = jsonStr;

    const title = encodeURIComponent(`Add ${name} to Are we bio yet?`);
    const body = encodeURIComponent(
      `Please add **${name}** (\`${repo}\`) to \`data/curated.json\`:\n\n\`\`\`json\n${jsonStr}\n\`\`\`\n`
    );
    $("#btn-open-gh-issue").href = `https://github.com/arewebioyet/arewebioyet.github.io/issues/new?title=${title}&body=${body}`;
  };

  ["#sub-name", "#sub-repo", "#sub-crate", "#sub-domain", "#sub-kind", "#sub-origin", "#sub-replaces", "#sub-status", "#sub-desc"].forEach((id) => {
    $(id).addEventListener("input", updatePreview);
    $(id).addEventListener("change", updatePreview);
  });
  $("#btn-copy-json").addEventListener("click", () => {
    navigator.clipboard?.writeText($("#sub-json-preview").textContent);
    $("#btn-copy-json").textContent = "Copied!";
    setTimeout(() => ($("#btn-copy-json").textContent = "Copy JSON Entry"), 1500);
  });
  updatePreview();
}

/* ---------- Navigation & Control Wiring ---------- */
function switchTab(tab) {
  state.tab = tab;
  $$(".nav-tab").forEach((b) => {
    const active = b.dataset.tab === tab;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", active ? "true" : "false");
  });
  $$(".view-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `view-${tab}`);
  });
  writeUrlState();
}

function syncControlsToState() {
  $("#search-input").value = state.q;
  $("#search-clear").style.display = state.q ? "grid" : "none";
  $("#filter-kind").value = state.kind;
  $("#filter-status").value = state.status;
  $("#filter-completeness").value = state.completeness;
  $("#filter-activity").value = state.activity;
  $("#sort-by").value = state.sort;

  $$("#origin-toggle button").forEach((b) => b.classList.toggle("active", b.dataset.origin === state.origin));
  $$("#view-toggle button").forEach((b) => b.classList.toggle("active", b.dataset.layout === state.layout));
}

function wireEvents() {
  $$(".nav-tab").forEach((b) => {
    b.addEventListener("click", () => switchTab(b.dataset.tab));
  });

  $("#btn-open-contribute").addEventListener("click", () => switchTab("contribute"));
  $("#brand-home").addEventListener("click", (e) => {
    e.preventDefault();
    state.q = "";
    state.domain = "all";
    state.origin = "all";
    state.kind = "all";
    state.status = "all";
    state.completeness = "all";
    state.activity = "all";
    switchTab("catalog");
    syncControlsToState();
    renderAll();
  });

  // Hero KPI quick-filter clicks
  $$(".kpi-card[data-quickfilter]").forEach((card) => {
    card.addEventListener("click", () => {
      const qf = card.dataset.quickfilter;
      state.q = "";
      state.domain = "all";
      state.origin = "all";
      state.kind = "all";
      state.status = "all";
      state.completeness = "all";
      state.activity = "all";
      if (qf === "production") state.status = "production";
      else if (qf === "rewrite") {
        switchTab("rewrites");
        syncControlsToState();
        renderAll();
        return;
      } else if (qf === "very_active") state.activity = "very_active";
      switchTab("catalog");
      syncControlsToState();
      renderAll();
    });
  });

  let searchTimer = null;
  $("#search-input").addEventListener("input", (e) => {
    state.q = e.target.value;
    $("#search-clear").style.display = state.q ? "grid" : "none";
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.visibleCount = state.pageSize;
      renderCatalog();
      writeUrlState();
    }, 100);
  });

  $("#search-clear").addEventListener("click", () => {
    state.q = "";
    $("#search-input").value = "";
    $("#search-clear").style.display = "none";
    state.visibleCount = state.pageSize;
    renderCatalog();
    writeUrlState();
  });

  $$("#origin-toggle button").forEach((b) => {
    b.addEventListener("click", () => {
      state.origin = b.dataset.origin;
      state.visibleCount = state.pageSize;
      syncControlsToState();
      renderAll();
    });
  });

  $$("#view-toggle button").forEach((b) => {
    b.addEventListener("click", () => {
      state.layout = b.dataset.layout;
      syncControlsToState();
      renderCatalog();
      writeUrlState();
    });
  });

  [
    ["#filter-kind", "kind"],
    ["#filter-status", "status"],
    ["#filter-completeness", "completeness"],
    ["#filter-activity", "activity"],
    ["#sort-by", "sort"],
  ].forEach(([sel, key]) => {
    $(sel).addEventListener("change", (e) => {
      state[key] = e.target.value;
      state.visibleCount = state.pageSize;
      renderAll();
    });
  });

  $("#btn-load-more").addEventListener("click", () => {
    state.visibleCount += state.pageSize;
    renderCatalog();
  });

  $("#rewrite-search").addEventListener("input", (e) => {
    state.rewriteQ = e.target.value;
    renderRewrites();
  });

  $("#drawer-close").addEventListener("click", closeDrawer);
  $("#drawer-backdrop").addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.selectedId) closeDrawer();
  });
}

function renderAll() {
  renderDomainStrip();
  renderCatalog();
  writeUrlState();
}

/* ---------- Bootstrap ---------- */
async function init() {
  initTheme();
  readUrlState();
  wireEvents();

  try {
    const resp = await fetch("data/catalog.json");
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();

    // Precompute search haystack per project
    for (const p of data.projects) {
      p._search = [
        p.name,
        p.repo,
        p.crate,
        p.description,
        p.domain,
        ...(p.secondary_domains || []),
        ...(p.tags || []),
        ...(p.replaces || []),
        p.rewrite_note || "",
        p.status_note || "",
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
    }

    state.data = data;
    renderHero();
    syncControlsToState();
    switchTab(state.tab);
    renderDomainStrip();
    renderCatalog();
    renderRewrites();
    renderReadiness();
    initSubmissionForm();

    if (state.selectedId) {
      openDrawer(state.selectedId);
    }
  } catch (err) {
    $("#catalog-container").innerHTML = `<div class="empty-state">
      <h3>Failed to load catalog data</h3>
      <p class="mono">${esc(err.message)}</p>
    </div>`;
  }
}

init();
