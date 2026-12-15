/**
 * catalogs.js - Resilient CORS-enabled SIMBAD TAP & VizieR catalog fetchers + null-safe Aladin v3 layer builder.
 * Per-catalog AbortController & requestId isolation + verified HTTPS/CORS mirror chains.
 * Shared by index.html (app.js) and aladin.html.
 */
(function (global) {
  "use strict";

  // Verified HTTPS + Access-Control-Allow-Origin: * mirrors only
  const SIMBAD_MIRRORS = [
    { id: "CfA", url: "https://simbad.cfa.harvard.edu/simbad/sim-tap/sync" },
  ];

  const VIZIER_MIRRORS = [
    { id: "CfA", type: "tsv", url: "https://vizier.cfa.harvard.edu/viz-bin/asu-tsv" },
  ];

  const _preferredMirror = new Map(); // group -> mirror.id
  const _controllers = new Map();     // catKey -> AbortController
  const _reqIds = new Map();          // catKey -> number

  const CATALOG_SPECS = {
    gaia: {
      label: "Gaia DR3",
      vizierTable: "I/355/gaiadr3",
      idCol: "Source",
      raCol: "RA_ICRS",
      decCol: "DE_ICRS",
      magCols: ["Gmag", "BPmag", "RPmag"],
      magBand: "G",
      maxRows: 350,
      color: "#00d2ff",
      sourceSize: 8,
    },
    ps1: {
      label: "Pan-STARRS",
      vizierTable: "II/349/ps1",
      idCol: "objID",
      raCol: "RAJ2000",
      decCol: "DEJ2000",
      magCols: ["rmag", "gmag", "imag"],
      magBand: "r",
      maxRows: 300,
      color: "#f59e0b",
      sourceSize: 8,
    },
    twoMass: {
      label: "2MASS",
      vizierTable: "II/246/out",
      idCol: "2MASS",
      raCol: "RAJ2000",
      decCol: "DEJ2000",
      magCols: ["Jmag", "Hmag", "Kmag"],
      magBand: "J",
      maxRows: 250,
      color: "#e05252",
      sourceSize: 8,
    },
    simbad: {
      label: "SIMBAD",
      magCols: ["V", "G", "R", "B"],
      magBand: "V",
      maxRows: 150,
      color: "#10b981",
      sourceSize: 10,
    },
  };

  function beginCatalogRequest(catKey) {
    const prev = _controllers.get(catKey);
    if (prev) {
      try { prev.abort(); } catch (_) {}
    }
    const ctrl = new AbortController();
    _controllers.set(catKey, ctrl);
    const reqId = (_reqIds.get(catKey) || 0) + 1;
    _reqIds.set(catKey, reqId);
    return { signal: ctrl.signal, reqId };
  }

  function isCurrentRequest(catKey, reqId) {
    return _reqIds.get(catKey) === reqId;
  }

  function abortCatalog(catKey) {
    const prev = _controllers.get(catKey);
    if (prev) {
      try { prev.abort(); } catch (_) {}
      _controllers.delete(catKey);
    }
    _reqIds.set(catKey, (_reqIds.get(catKey) || 0) + 1);
  }

  function abortAllCatalogs() {
    for (const [k, ctrl] of _controllers.entries()) {
      try { ctrl.abort(); } catch (_) {}
      _reqIds.set(k, (_reqIds.get(k) || 0) + 1);
    }
    _controllers.clear();
  }

  function orderedMirrors(group, list) {
    const pref = _preferredMirror.get(group);
    if (!pref || list.length <= 1) return list;
    return [...list].sort((a, b) => (a.id === pref ? -1 : b.id === pref ? 1 : 0));
  }

  function toFiniteNum(v) {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function pickMagnitude(data, cols) {
    for (const c of cols) {
      const val = toFiniteNum(data[c]);
      if (val !== null) return { mag: val, band: c.replace(/mag$/i, "") };
    }
    return { mag: null, band: "" };
  }

  async function fetchWithRetry(url, { signal, timeoutMs = 15000, retries = 1 } = {}) {
    let lastErr = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
      const ctrl = new AbortController();
      const onParentAbort = () => ctrl.abort();
      if (signal) signal.addEventListener("abort", onParentAbort, { once: true });
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const resp = await fetch(url, { signal: ctrl.signal, mode: "cors" });
        clearTimeout(timer);
        if (signal) signal.removeEventListener("abort", onParentAbort);
        if (resp.ok) return resp;
        const retryable = [429, 502, 503, 504].includes(resp.status);
        lastErr = new Error(`HTTP ${resp.status}`);
        if (!retryable || attempt >= retries) throw lastErr;
      } catch (err) {
        clearTimeout(timer);
        if (signal) signal.removeEventListener("abort", onParentAbort);
        if (signal && signal.aborted) throw err;
        lastErr = err;
        if (attempt >= retries) throw lastErr;
      }
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
    throw lastErr || new Error("Fetch failed");
  }

  async function fetchSimbadSources(ra, dec, radiusDeg, { signal } = {}) {
    const adql =
      `SELECT TOP ${CATALOG_SPECS.simbad.maxRows} ` +
      `b.main_id,b.ra,b.dec,b.otype,b.nbref,f.V,f.G,f.R,f.B ` +
      `FROM basic AS b LEFT JOIN allfluxes AS f ON b.oid=f.oidref ` +
      `WHERE 1=CONTAINS(POINT('ICRS',b.ra,b.dec),CIRCLE('ICRS',${Number(ra).toFixed(6)},${Number(dec).toFixed(6)},${Number(radiusDeg).toFixed(5)}))`;

    let lastErr = null;
    for (const mirror of orderedMirrors("simbad", SIMBAD_MIRRORS)) {
      if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
      try {
        const url = `${mirror.url}?request=doQuery&lang=adql&format=json&query=${encodeURIComponent(adql)}`;
        const resp = await fetchWithRetry(url, { signal, timeoutMs: 15000, retries: 1 });
        const json = await resp.json();
        const rows = Array.isArray(json.data) ? json.data : [];
        rows.sort((a, b) => (Number(b[4]) || 0) - (Number(a[4]) || 0));

        const sources = [];
        for (const r of rows) {
          const sRa = toFiniteNum(r[1]);
          const sDec = toFiniteNum(r[2]);
          if (sRa === null || sDec === null) continue;
          const data = {
            main_id: r[0] != null ? String(r[0]).trim() : "",
            otype: r[3] != null ? String(r[3]).trim() : "",
            nbref: toFiniteNum(r[4]),
            V: toFiniteNum(r[5]),
            G: toFiniteNum(r[6]),
            R: toFiniteNum(r[7]),
            B: toFiniteNum(r[8]),
          };
          const picked = pickMagnitude(data, CATALOG_SPECS.simbad.magCols);
          data._mag = picked.mag;
          data._band = picked.band;
          sources.push({ ra: sRa, dec: sDec, data });
        }
        _preferredMirror.set("simbad", mirror.id);
        return { sources, mirror: mirror.id };
      } catch (err) {
        if (signal && signal.aborted) throw err;
        lastErr = err;
      }
    }
    throw lastErr || new Error("All SIMBAD mirrors failed");
  }

  function parseVizierTsv(tsvText, spec) {
    if (!tsvText || tsvText.includes("Can't connect to ReferenceDirectory")) {
      return null;
    }
    const lines = tsvText.split(/\r?\n/);
    let headers = null;
    const sources = [];
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      if (!headers) {
        headers = raw.split("\t").map((h) => h.trim());
        continue;
      }
      if (/^[-\s\t]+$/.test(raw)) continue;
      if (sources.length === 0 && /^(?:deg|mag|arcsec|mas|--|\s|\t|")+$/.test(line)) continue;
      const cols = raw.split("\t");
      if (cols.length < 3) continue;
      const row = {};
      for (let i = 0; i < headers.length; i++) {
        row[headers[i]] = (cols[i] || "").trim();
      }
      const sRa = toFiniteNum(row[spec.raCol]);
      const sDec = toFiniteNum(row[spec.decCol]);
      if (sRa === null || sDec === null) continue;
      const data = { id: row[spec.idCol] || "" };
      data[spec.idCol] = data.id;
      for (const mc of spec.magCols) {
        data[mc] = toFiniteNum(row[mc]);
      }
      const picked = pickMagnitude(data, spec.magCols);
      data._mag = picked.mag;
      data._band = picked.band;
      sources.push({ ra: sRa, dec: sDec, data });
    }
    return sources;
  }

  async function fetchVizierSources(catKey, ra, dec, radiusDeg, magLimit, { signal } = {}) {
    const spec = CATALOG_SPECS[catKey];
    if (!spec) throw new Error(`Unknown catalog: ${catKey}`);
    const primaryMag = spec.magCols[0];
    const hasMag = Number.isFinite(magLimit);
    const outCols = [spec.idCol, spec.raCol, spec.decCol, ...spec.magCols].join(",");
    const cStr = `${Number(ra).toFixed(6)} ${Number(dec).toFixed(6)}`;

    let lastErr = null;
    for (const mirror of orderedMirrors("vizier", VIZIER_MIRRORS)) {
      if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
      try {
        const params = new URLSearchParams({
          "-source": spec.vizierTable,
          "-c": cStr,
          "-c.rd": Number(radiusDeg).toFixed(5),
          "-out": outCols,
          "-sort": primaryMag,
          "-out.max": String(spec.maxRows),
        });
        if (hasMag) params.set(primaryMag, `<=${Number(magLimit).toFixed(2)}`);
        const tsvUrl = `${mirror.url}?${params.toString()}`;
        const resp = await fetchWithRetry(tsvUrl, { signal, timeoutMs: 15000, retries: 1 });
        const text = await resp.text();
        const parsed = parseVizierTsv(text, spec);
        if (parsed !== null) {
          _preferredMirror.set("vizier", mirror.id);
          return { sources: parsed, mirror: mirror.id };
        }
        lastErr = new Error(`${mirror.id} backend unavailable`);
      } catch (err) {
        if (signal && signal.aborted) throw err;
        lastErr = err;
      }
    }
    throw lastErr || new Error("All VizieR mirrors failed");
  }

  function createSafeCatalogLayer(A, { name, color, sourceSize = 8, sources = [], showMagLabel = false }) {
    const cat = A.catalog({
      name,
      color,
      sourceSize,
      onClick: "showTable",
      shape: (source, canvasCtx) => {
        try {
          const x = source.x;
          const y = source.y;
          if (!Number.isFinite(x) || !Number.isFinite(y)) return;
          const r = Math.max(2.5, (sourceSize || 8) / 2);
          canvasCtx.save();
          canvasCtx.beginPath();
          canvasCtx.arc(x, y, r, 0, 2 * Math.PI);
          canvasCtx.strokeStyle = color;
          canvasCtx.lineWidth = 1.4;
          canvasCtx.stroke();
          if (showMagLabel && source.data && Number.isFinite(source.data._mag)) {
            canvasCtx.font = "600 9px 'JetBrains Mono', monospace";
            canvasCtx.fillStyle = color;
            canvasCtx.fillText(source.data._mag.toFixed(1), x + r + 3, y + 3);
          }
          canvasCtx.restore();
        } catch (_) {}
      },
    });

    const aSources = [];
    for (const s of sources) {
      try {
        if (!Number.isFinite(s.ra) || !Number.isFinite(s.dec)) continue;
        aSources.push(A.source(s.ra, s.dec, s.data || {}));
      } catch (_) {}
    }
    if (aSources.length > 0) cat.addSources(aSources);
    return cat;
  }

  const VIZIER_PRESETS = [
    { id: "II/349/ps1", name: "Pan-STARRS DR1", desc: "Pan-STARRS1 (PS1) optical grizy photometry", keywords: "panstarrs pan-starrs ps1 optical grizy" },
    { id: "V/154/sdss16", name: "SDSS DR16", desc: "Sloan Digital Sky Survey DR16 ugriz photometry", keywords: "sdss sloan dr16 ugriz optical" },
    { id: "II/328/allwise", name: "AllWISE", desc: "AllWISE mid-infrared W1-W4 source catalog", keywords: "wise allwise mir infrared" },
    { id: "II/365/catwise", name: "CatWISE2020", desc: "CatWISE2020 deep W1/W2 infrared catalog", keywords: "catwise wise infrared proper motion" },
    { id: "II/336/apass9", name: "APASS DR9", desc: "AAVSO Photometric All-Sky Survey DR9 BVgri", keywords: "apass aavso bvgri photometry" },
    { id: "II/379/smssdr4", name: "SkyMapper DR4", desc: "SkyMapper Southern Sky Survey DR4 uvgriz", keywords: "skymapper smss southern dr4" },
    { id: "I/284/out", name: "USNO-B1.0", desc: "USNO-B1.0 all-sky astrometric & photographic catalog", keywords: "usno usno-b1 astrometry" },
    { id: "I/322A/out", name: "UCAC4", desc: "Fourth U.S. Naval Observatory CCD Astrograph Catalog", keywords: "ucac4 astrometry proper motion" },
    { id: "VII/291/gladep", name: "GLADE+", desc: "GLADE+ galaxy catalog for gravitational-wave & transient follow-up", keywords: "glade galaxy redshift gw" },
    { id: "II/335/galex_ais", name: "GALEX AIS", desc: "GALEX All-Sky Imaging Survey FUV/NUV", keywords: "galex uv fuv nuv ultraviolet" },
    { id: "VIII/65/nvss", name: "NVSS", desc: "NRAO VLA Sky Survey 1.4 GHz radio catalog", keywords: "nvss radio vla 1.4ghz" },
    { id: "IX/67/2sxps", name: "Swift 2SXPS", desc: "Second Swift-XRT Point Source Catalog (X-ray)", keywords: "swift xrt 2sxps xray x-ray" },
    { id: "I/355/gaiadr3", name: "Gaia DR3", desc: "Gaia Data Release 3 astrometry & G/BP/RP photometry", keywords: "gaia dr3 astrometry parallax" },
    { id: "II/246/out", name: "2MASS", desc: "2MASS All-Sky Point Source Catalog (J/H/Ks NIR)", keywords: "2mass twomass nir jhk infrared" },
  ];

  function filterVizierPresets(query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return VIZIER_PRESETS.map((p) => ({ id: p.id, desc: `${p.name} — ${p.desc}`, preset: true }));
    const tokens = q.split(/\s+/).filter(Boolean);
    return VIZIER_PRESETS.filter((p) => {
      const hay = `${p.id} ${p.name} ${p.desc} ${p.keywords}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    }).map((p) => ({ id: p.id, desc: `${p.name} — ${p.desc}`, preset: true }));
  }

  function parseMetacatTsv(tsvText) {
    if (!tsvText) return [];
    const lines = tsvText.split(/\r?\n/);
    let headerIdx = -1;
    let headers = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line || line.startsWith("#")) continue;
      if (headerIdx === -1) {
        headerIdx = i;
        headers = line.split("\t").map((h) => h.trim().toLowerCase());
        break;
      }
    }
    if (headerIdx === -1) return [];
    const nameIdx = headers.indexOf("name");
    const titleIdx = headers.indexOf("title");
    if (nameIdx < 0) return [];
    const out = [];
    for (let i = headerIdx + 3; i < lines.length; i++) {
      const line = lines[i];
      if (!line || line.startsWith("#")) {
        if (out.length > 0) break;
        continue;
      }
      const cols = line.split("\t");
      const id = (cols[nameIdx] || "").trim();
      const desc = titleIdx >= 0 ? (cols[titleIdx] || "").trim() : "";
      if (id && !/^[-]+$/.test(id)) out.push({ id, desc, preset: false });
      if (out.length >= 15) break;
    }
    return out;
  }

  async function searchVizierMetadata(query, { signal } = {}) {
    const raw = String(query || "").trim();
    if (raw.length < 2) return [];
    const safeQ = raw.replace(/'/g, "''").toLowerCase();
    const adql =
      `SELECT TOP 15 table_name, description FROM tap_schema.tables ` +
      `WHERE LOWER(table_name) LIKE '%${safeQ}%' OR LOWER(description) LIKE '%${safeQ}%'`;
    const mirrors = orderedMirrors("vizier_meta", [
      { id: "CDS_TAP", type: "tap", url: "https://tapvizier.cds.unistra.fr/TAPVizieR/tap/sync" },
      { id: "CfA_META", type: "meta", url: "https://vizier.cfa.harvard.edu/viz-bin/asu-tsv" },
    ]);

    for (const m of mirrors) {
      if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
      try {
        if (m.type === "tap") {
          const url = `${m.url}?request=doQuery&lang=adql&format=json&query=${encodeURIComponent(adql)}`;
          const resp = await fetchWithRetry(url, { signal, timeoutMs: 5000, retries: 0 });
          const json = await resp.json();
          const rows = Array.isArray(json.data) ? json.data : [];
          _preferredMirror.set("vizier_meta", m.id);
          return rows
            .filter((r) => r && r[0])
            .map((r) => ({ id: String(r[0]).trim(), desc: r[1] != null ? String(r[1]).trim() : "", preset: false }));
        } else {
          const params = new URLSearchParams({
            "-source": "METAcat",
            "-words": raw,
            "-out": "name,title",
            "-out.max": "15",
          });
          const resp = await fetchWithRetry(`${m.url}?${params.toString()}`, { signal, timeoutMs: 8000, retries: 0 });
          const text = await resp.text();
          _preferredMirror.set("vizier_meta", m.id);
          return parseMetacatTsv(text);
        }
      } catch (err) {
        if (signal && signal.aborted) throw err;
      }
    }
    return [];
  }

  global.DOTCatalogs = {
    CATALOG_SPECS,
    VIZIER_PRESETS,
    filterVizierPresets,
    searchVizierMetadata,
    beginCatalogRequest,
    isCurrentRequest,
    abortCatalog,
    abortAllCatalogs,
    fetchSimbadSources,
    fetchVizierSources,
    createSafeCatalogLayer,
  };
})(window);
