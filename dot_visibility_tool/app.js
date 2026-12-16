/**
 * app.js - UI Controller & Interactive Visualizer for DOT Devasthal Visibility Planner
 */

// Application State
const state = {
  target: {
    name: "SN2006aj",
    ra: 50.41542,        // deg
    dec: 16.86750,       // deg
    raHms: "03:21:39.7",
    decDms: "+16:52:03"
  },
  dateStr: new Date(Date.now() + 5.5 * 3600000).toISOString().split("T")[0],
  timeMode: "IST", // "IST" (local) or "UT"
  limits: {
    lower: 20.0,
    upper: 86.0
  },
  selectedTelescope: "DOT",
  currentTimeline: null,
  scrubberHour: 20.0,  // default evening time
  isLiveTracking: true,
  liveInterval: null,
  isPlaying: false,
  playInterval: null,
  radarProjection: "telescope", // "telescope" (N-top, E-right as in screenshot) or "astro" (N-top, E-left)
  showConstellations: true,
  
  // Instrument FOV
  selectedInstrument: "ADFOSC",
  fovOffset: { e: 0, n: 0 },
  instruments: {
    ADFOSC: {
      name: "ADFOSC (ARIES Devasthal Faint Object Spectros-Camera)",
      type: "Optical Imager & Spectrograph",
      fovW: 13.6,      // arcmin
      fovH: 13.6,      // arcmin
      hasSlit: true,
      showSlit: false,
      slitLen: 8.0,    // arcmin
      slitWidth: 1.2,  // arcsec
      slitOptions: [0.4, 0.8, 1.2, 1.6, 2.0, 3.0, 4.0],
      pa: 0            // position angle deg
    },
    TANSPEC: {
      name: "TANSPEC (TIFR-ARIES Near-Infrared Spectrometer)",
      type: "0.55-2.5µm Imager & Spectrograph",
      fovW: 1.0,       // arcmin (60 arcsec)
      fovH: 1.0,       // arcmin
      hasSlit: true,
      showSlit: false,
      slitLen: 1.0,    // arcmin (60 arcsec)
      slitWidth: 1.0,  // arcsec
      slitOptions: [0.5, 1.0, 2.0, 4.0],
      pa: 0
    },
    TIRCAM2: {
      name: "TIRCAM2 (TIFR Near-IR Imaging Camera-II)",
      type: "3.6m DOT NIR Imager (J/H/K/nbL, 0.169\"/pix)",
      fovW: 86.5 / 60.0, // 1.4417 arcmin (86.5 arcsec)
      fovH: 86.5 / 60.0, // 1.4417 arcmin (86.5 arcsec)
      hasSlit: false,
      slitLen: 0,
      slitWidth: 0,
      pa: 0
    },
    CCD4K: {
      name: "3.6m DOT 4K×4K CCD Imager",
      type: "3.6m DOT Optical Imager",
      fovW: 6.5,       // arcmin
      fovH: 6.5,       // arcmin
      hasSlit: false,
      slitLen: 0,
      slitWidth: 0,
      pa: 0
    },
    DFOT_2K: {
      name: "1.3m DFOT 2K×2K CCD Imager",
      type: "1.3m DFOT Optical Imager (18'×18')",
      fovW: 18.0,      // arcmin
      fovH: 18.0,      // arcmin
      hasSlit: false,
      slitLen: 0,
      slitWidth: 0,
      pa: 0
    },
    DOTIFS: {
      name: "DOTIFS (Devasthal Integral Field Spectrograph)",
      type: "Multi-lenslet Array IFU",
      fovW: 8.7 / 60.0, // 8.7 arcsec in arcmin
      fovH: 7.3 / 60.0, // 7.3 arcsec in arcmin
      hasSlit: false,
      slitLen: 0,
      slitWidth: 0,
      pa: 0
    },
    CUSTOM: {
      name: "Custom Manual FOV",
      type: "User Defined Aperture",
      fovW: 10.0,
      fovH: 10.0,
      hasSlit: true,
      slitLen: 5.0,
      slitWidth: 1.5,
      slitOptions: [0.5, 1.0, 1.5, 2.0, 5.0],
      pa: 0
    }
  },
  
  // Survey & Catalogs
  currentSurvey: "P/DSS2/color",
  surveys: [
    { id: "P/DSS2/color", name: "DSS2 Color (Optical)" },
    { id: "P/PanSTARRS/DR1/color-z-zg-g", name: "Pan-STARRS DR1 (Deep Optical)" },
    { id: "P/SDSS9/color", name: "SDSS9 Color" },
    { id: "P/2MASS/color", name: "2MASS Color (Near-IR J/H/K)" },
    { id: "P/allWISE/color", name: "WISE (Mid-Infrared)" },
    { id: "P/SkyMapper/color", name: "SkyMapper (Southern)" }
  ],
  aladinInstance: null,
  aladinOverlay: null,
  isFovMaximized: false,
  crosshair: {
    show: true,
    radiusArcsec: 15.0
  },

  catalogs: {
    gaia: { active: false, instance: null, name: "Gaia DR3", color: "#00d2ff", shape: "circle", size: 8, table: "I/355/gaiadr3", limit: 350 },
    simbad: { active: false, instance: null, name: "SIMBAD", color: "#10b981", shape: "square", size: 10, limit: 150 },
    twoMass: { active: false, instance: null, name: "2MASS (NIR)", color: "#f59e0b", shape: "rhomb", size: 8, table: "II/246/out", limit: 200 },
    panstarrs: { active: false, instance: null, name: "Pan-STARRS", color: "#ec4899", shape: "cross", size: 8, table: "II/349/ps1", limit: 200 },
    batch: { active: false, instance: null, name: "Batch Targets", color: "#eab308", shape: "diamond", size: 12 }
  },

  // Batch
  batchTargets: [],
  plotBatchOverlay: false
};

// Built-in Target Sample Archival Inventory from Table 1 (DOT, 2026-11-17)
const SAMPLE_DOT_CATALOG = [
  { name: "GRB130822A", ra: "01:51:42.7", dec: "-03:12:25", z: 0.154 },
  { name: "GRB160821B", ra: "18:39:54.0", dec: "+62:23:34", z: 0.162 },
  { name: "GRB210919A", ra: "05:21:02.0", dec: "+01:18:40", z: 0.242 },
  { name: "GRB211211A", ra: "14:09:10.5", dec: "+27:53:21", z: 0.076 },
  { name: "GRB070724A", ra: "01:51:14.1", dec: "-18:35:40", z: 0.457 },
  { name: "GRB080517",  ra: "06:48:58.0", dec: "+50:44:07", z: 0.089 },
  { name: "GRB130603B", ra: "11:28:48.3", dec: "+17:04:17", z: 0.356 },
  { name: "GRB150101B", ra: "12:32:05.0", dec: "-10:56:01", z: 0.134 },
  { name: "GRB080605",  ra: "17:28:30.1", dec: "+04:00:56", z: 1.640 },
  { name: "GRB 200716C", ra: "13:04:02.6", dec: "+29:38:41", z: 0.341 },
  { name: "GRB 060123", ra: "11:58:47.5", dec: "+45:30:51", z: 0.560 },
  { name: "GRB 050509B", ra: "12:36:12.3", dec: "+28:58:59", z: 0.225 },
  { name: "GRB 091130B", ra: "13:32:35.1", dec: "+34:05:19", z: 0.282 },
  { name: "SN2006aj",   ra: "03:21:39.7", dec: "+16:52:03", z: 0.033 },
  { name: "GRB 101219A", ra: "04:58:20.5", dec: "-02:32:23", z: 0.718 },
  { name: "GRB 110106A", ra: "05:17:12.7", dec: "+64:10:23", z: 0.093 },
  { name: "GRB 110825A", ra: "02:59:11.9", dec: "+15:25:41", z: 0.300 },
  { name: "GRB 051006", ra: "07:23:13.9", dec: "+09:30:30", z: 1.059 },
  { name: "UGC 03317",  ra: "05:33:37.5", dec: "+73:43:26", z: 0.004 },
  { name: "PS18kh",     ra: "07:56:54.5", dec: "+34:15:44", z: 0.074 },
  { name: "SDSS J0748", ra: "07:48:20.7", dec: "+47:12:14", z: 0.062 },
  { name: "UGC 01791",  ra: "02:19:53.7", dec: "+28:14:53", z: 0.016 },
  { name: "AT2018bsi",  ra: "08:15:26.6", dec: "+45:35:32", z: 0.051 },
  { name: "SA 95 (Standard)", ra: "03:53:20.6", dec: "+00:16:35" },
  { name: "SA 98 (Standard)", ra: "06:52:03.4", dec: "-00:27:18" }
];

// Global Chart References
let elevationChart = null;
let moonChart = null;

// Initialization
document.addEventListener("DOMContentLoaded", () => {
  setupClocks();
  setupEventListeners();
  populatePresets();
  if (!loadBatchTargetsFromStorage()) {
    state.batchTargets = [];
    renderBatchTable();
  }
  
  // Initial date picker (observatory local date)
  state.dateStr = getCurrentObservatoryDateStr(new Date());
  document.getElementById("obsDateInput").value = state.dateStr;

  // Run initial calculation
  recalculateAll();

  // Start in live tracking mode synced to current time
  setLiveTracking(true, { syncNow: true });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && state.isLiveTracking) {
      syncToLiveNow();
    }
  });
  
  // Initialize Aladin Lite
  initAladinLite();
  
  // Resize observer for charts & canvas
  window.addEventListener("resize", () => {
    drawSkyRadar();
    drawFallbackFov();
  });

  // Live Devasthal weather (DOT + DFOT) & All-Sky Camera
  initLiveWeather();
});

/**
 * Real-time Observatory Clocks (IST, UTC, LST)
 */
function setupClocks() {
  function tick() {
    const now = new Date();
    
    // UTC
    const utcHours = now.getUTCHours();
    const utcMinutes = now.getUTCMinutes();
    const utcSeconds = now.getUTCSeconds();
    const utcStr = `${String(utcHours).padStart(2, "0")}:${String(utcMinutes).padStart(2, "0")}:${String(utcSeconds).padStart(2, "0")} UT`;
    document.getElementById("clockUtc").textContent = utcStr;

    // IST (UTC + 5.5)
    const istMs = now.getTime() + (5.5 * 3600 * 1000) + (now.getTimezoneOffset() * 60 * 1000);
    const istDate = new Date(istMs);
    const istH = String(istDate.getHours()).padStart(2, "0");
    const istM = String(istDate.getMinutes()).padStart(2, "0");
    const istS = String(istDate.getSeconds()).padStart(2, "0");
    document.getElementById("clockIst").textContent = `${istH}:${istM}:${istS} IST`;

    // LST at Devasthal (lon = 79.6844 E)
    const curUtHours = utcHours + utcMinutes / 60.0 + utcSeconds / 3600.0;
    const jd = getJulianDay(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate(), curUtHours);
    const lstDeg = getLST(jd, DOT_OBSERVATORY.lon);
    document.getElementById("clockLst").textContent = degToHms(lstDeg, "hms");

    // Update live line on chart if visible
    if (elevationChart && elevationChart.ctx) {
      elevationChart.update("none");
    }
  }
  tick();
  setInterval(tick, 1000);
}

/**
 * Event Listeners
 */
function setupEventListeners() {
  // Coordinate input listeners
  const raInput = document.getElementById("targetRaInput");
  const decInput = document.getElementById("targetDecInput");
  const nameInput = document.getElementById("targetNameInput");

  function onCoordChange() {
    const raRes = parseRA(raInput.value);
    const decRes = parseDec(decInput.value);
    const feedback = document.getElementById("coordFeedback");

    if (raRes.valid && decRes.valid) {
      state.target.ra = raRes.deg;
      state.target.dec = decRes.deg;
      state.target.raHms = degToHms(raRes.deg, ":");
      state.target.decDms = degToDms(decRes.deg, ":");
      state.target.name = nameInput.value.trim() || "Target";

      feedback.className = "coord-feedback";
      feedback.innerHTML = `<span><strong>RA:</strong> ${degToHms(raRes.deg, "hms")} (${raRes.deg.toFixed(4)}°)</span>
                            <span><strong>Dec:</strong> ${degToDms(decRes.deg, "dms")} (${decRes.deg.toFixed(4)}°)</span>`;
      recalculateAll();
    } else {
      feedback.className = "coord-feedback error";
      const err = !raRes.valid ? `RA error: ${raRes.error}` : `Dec error: ${decRes.error}`;
      feedback.innerHTML = `<span>${err}</span>`;
    }
  }

  raInput.addEventListener("input", onCoordChange);
  decInput.addEventListener("input", onCoordChange);
  nameInput.addEventListener("input", () => {
    state.target.name = nameInput.value.trim() || "Target";
  });

  // SIMBAD Resolver Button
  document.getElementById("btnResolveSimbad").addEventListener("click", resolveSimbad);

  // Date controls
  document.getElementById("obsDateInput").addEventListener("change", (e) => {
    if (state.isLiveTracking) setLiveTracking(false);
    state.dateStr = e.target.value;
    recalculateAll();
  });
  document.getElementById("btnDateToday").addEventListener("click", () => {
    state.dateStr = getCurrentObservatoryDateStr(new Date());
    document.getElementById("obsDateInput").value = state.dateStr;
    recalculateAll();
  });
  document.getElementById("btnDatePrev").addEventListener("click", () => shiftDate(-1));
  document.getElementById("btnDateNext").addEventListener("click", () => shiftDate(1));

  // Time Mode buttons (Local IST vs UT, matching screenshot)
  const btnLocal = document.getElementById("btnUseLocal");
  const btnUt = document.getElementById("btnUseUt");
  btnLocal.addEventListener("click", () => {
    state.timeMode = "IST";
    btnLocal.classList.add("active");
    btnUt.classList.remove("active");
    updateSummaryCards();
    updateCharts();
    updateScrubberDisplay();
  });
  btnUt.addEventListener("click", () => {
    state.timeMode = "UT";
    btnUt.classList.add("active");
    btnLocal.classList.remove("active");
    updateSummaryCards();
    updateCharts();
    updateScrubberDisplay();
  });

  // Limits input & DOT/DFOT telescope presets
  const lowerLimitInput = document.getElementById("lowerLimitInput");
  const upperLimitInput = document.getElementById("upperLimitInput");
  const btnPresetDOT = document.getElementById("btnPresetDOT");
  const btnPresetDFOT = document.getElementById("btnPresetDFOT");
  const limitHint = document.getElementById("telescopeLimitHint");

  function updateLimitsSummary() {
    const el = document.getElementById("limitsSummary");
    if (!el) return;
    const lim = getTelescopeLimits();
    const fmtDeg = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
    el.textContent = `${lim.label} · ${fmtDeg(lim.minAlt)}°–${fmtDeg(lim.maxAlt)}°`;
  }

  function applyTelescopePreset(tel, switchInstrument = true) {
    state.selectedTelescope = tel;
    if (tel === "DFOT") {
      state.limits.lower = 30.0;
      state.limits.upper = 90.0;
      if (btnPresetDFOT) btnPresetDFOT.classList.add("active");
      if (btnPresetDOT) btnPresetDOT.classList.remove("active");
      if (limitHint) {
        limitHint.textContent = "* 1.3m DFOT: 30° (AM ≤ 2.0) observable, 20–30° marginal, no zenith keyhole, northern limit Dec ≤ +75°.";
      }
      if (switchInstrument) {
        state.selectedInstrument = "DFOT_2K";
        const sel = document.getElementById("instrumentSelect");
        if (sel) sel.value = "DFOT_2K";
        updateInstrumentUI();
        updateAladinFov();
        drawFallbackFov();
      }
    } else {
      state.limits.lower = 20.0;
      state.limits.upper = 86.0;
      if (btnPresetDOT) btnPresetDOT.classList.add("active");
      if (btnPresetDFOT) btnPresetDFOT.classList.remove("active");
      if (limitHint) {
        limitHint.textContent = "* 3.6m DOT: ≥20° observable, 15–20° marginal, soft zenith keyhole >86°.";
      }
      if (switchInstrument && state.selectedInstrument === "DFOT_2K") {
        state.selectedInstrument = "ADFOSC";
        const sel = document.getElementById("instrumentSelect");
        if (sel) sel.value = "ADFOSC";
        updateInstrumentUI();
        updateAladinFov();
        drawFallbackFov();
      }
    }
    lowerLimitInput.value = state.limits.lower.toFixed(1);
    upperLimitInput.value = state.limits.upper.toFixed(1);
    updateLimitsSummary();
    recalculateAll();
  }

  if (btnPresetDOT) btnPresetDOT.addEventListener("click", () => applyTelescopePreset("DOT", true));
  if (btnPresetDFOT) btnPresetDFOT.addEventListener("click", () => applyTelescopePreset("DFOT", true));

  function onLimitInputChange() {
    const low = parseFloat(lowerLimitInput.value);
    const high = parseFloat(upperLimitInput.value);
    let changed = false;
    if (!isNaN(low) && low >= 0 && low < (isNaN(high) ? state.limits.upper : high)) {
      state.limits.lower = low;
      changed = true;
    }
    if (!isNaN(high) && high > state.limits.lower && high <= 90) {
      state.limits.upper = high;
      changed = true;
    }
    if (changed) {
      updateLimitsSummary();
      recalculateAll();
    }
  }
  lowerLimitInput.addEventListener("input", onLimitInputChange);
  lowerLimitInput.addEventListener("change", onLimitInputChange);
  upperLimitInput.addEventListener("input", onLimitInputChange);
  upperLimitInput.addEventListener("change", onLimitInputChange);
  updateLimitsSummary();

  // Load target from URL query parameters (?ra=...&dec=...&name=...) when opened from alert report
  const urlParams = new URLSearchParams(window.location.search);
  const qRa = parseFloat(urlParams.get("ra"));
  const qDec = parseFloat(urlParams.get("dec"));
  const qName = urlParams.get("name");
  if (!isNaN(qRa) && !isNaN(qDec)) {
    if (nameInput && qName) nameInput.value = qName;
    if (raInput) raInput.value = typeof degToHms === "function" ? degToHms(qRa, ":") : qRa.toFixed(6);
    if (decInput) decInput.value = typeof degToDms === "function" ? degToDms(qDec, ":") : qDec.toFixed(6);
    onCoordChange();
  }

  // Scrubber controls
  const scrubber = document.getElementById("timeScrubber");
  const onManualScrub = (e) => {
    if (state.isLiveTracking) setLiveTracking(false);
    state.scrubberHour = parseFloat(e.target.value);
    updateScrubberDisplay();
    drawSkyRadar();
  };
  scrubber.addEventListener("pointerdown", () => {
    if (state.isLiveTracking) setLiveTracking(false);
  });
  scrubber.addEventListener("input", onManualScrub);
  scrubber.addEventListener("change", onManualScrub);

  document.getElementById("btnScrubberNow").addEventListener("click", () => {
    setLiveTracking(true, { syncNow: true });
  });

  document.getElementById("btnScrubberTransit").addEventListener("click", () => {
    if (state.isLiveTracking) setLiveTracking(false);
    if (state.isPlaying) stopPlayAnimation();
    if (state.currentTimeline && state.currentTimeline.transit) {
      state.scrubberHour = state.currentTimeline.transit.timeHours;
      scrubber.value = state.scrubberHour.toFixed(2);
      updateScrubberDisplay();
      drawSkyRadar();
    }
  });

  document.getElementById("btnPlayPause").addEventListener("click", togglePlay);

  // Radar options
  document.getElementById("radarConstellationToggle").addEventListener("change", (e) => {
    state.showConstellations = e.target.checked;
    drawSkyRadar();
  });

  document.getElementById("radarProjectionSelect").addEventListener("change", (e) => {
    state.radarProjection = e.target.value;
    drawSkyRadar();
  });

  // Instrument selector
  const instSelect = document.getElementById("instrumentSelect");
  instSelect.addEventListener("change", (e) => {
    state.selectedInstrument = e.target.value;
    updateInstrumentUI();
    updateAladinFov();
    drawFallbackFov();
    if (state.catalogs && state.catalogs.twoMass && state.catalogs.twoMass.active) {
      reloadCatalogs();
    }
  });

  // Instrument parameter inputs
  document.getElementById("instFovW").addEventListener("input", onInstParamsChange);
  document.getElementById("instFovH").addEventListener("input", onInstParamsChange);
  document.getElementById("instSlitLen").addEventListener("input", onInstParamsChange);
  document.getElementById("instSlitWidth").addEventListener("input", onInstParamsChange);
  document.getElementById("instPA").addEventListener("input", (e) => {
    document.getElementById("instPADisplay").textContent = `${e.target.value}°`;
    onInstParamsChange();
  });

  // Slit Visibility Toggles (Yellow line on survey FOV)
  const slitToggle1 = document.getElementById("instShowSlitToggle");
  const slitToggle2 = document.getElementById("hudShowSlitToggle");
  const onSlitToggle = (val) => {
    const inst = state.instruments[state.selectedInstrument];
    if (inst) inst.showSlit = val;
    if (slitToggle1) slitToggle1.checked = val;
    if (slitToggle2) slitToggle2.checked = val;
    updateAladinFov();
    drawFallbackFov();
  };
  if (slitToggle1) slitToggle1.addEventListener("change", (e) => onSlitToggle(e.target.checked));
  if (slitToggle2) slitToggle2.addEventListener("change", (e) => onSlitToggle(e.target.checked));

  // Open Full Aladin & Catalogs link refresh on click/hover
  const fullAladinLink = document.getElementById("btnOpenFullAladin");
  if (fullAladinLink) {
    fullAladinLink.addEventListener("mouseenter", updateFullAladinLink);
    fullAladinLink.addEventListener("click", updateFullAladinLink);
  }

  // FoV Offset D-pad in #instrumentCard
  const getInstStep = () => {
    const el = document.getElementById("instOffsetStep");
    return Math.max(1, (el && parseFloat(el.value)) || 10);
  };
  const applyInstOffset = (dE, dN) => {
    state.fovOffset.e += dE;
    state.fovOffset.n += dN;
    const ro = document.getElementById("instOffsetReadout");
    if (ro) ro.textContent = `ΔE ${state.fovOffset.e >= 0 ? "+" : ""}${state.fovOffset.e}" · ΔN ${state.fovOffset.n >= 0 ? "+" : ""}${state.fovOffset.n}"`;
    updateAladinFov(true);
    drawFallbackFov();
    updateFullAladinLink();
  };
  const bindBtn = (id, fn) => { const b = document.getElementById(id); if (b) b.addEventListener("click", fn); };
  bindBtn("btnInstNudgeN", () => applyInstOffset(0, getInstStep()));
  bindBtn("btnInstNudgeS", () => applyInstOffset(0, -getInstStep()));
  bindBtn("btnInstNudgeE", () => applyInstOffset(getInstStep(), 0));
  bindBtn("btnInstNudgeW", () => applyInstOffset(-getInstStep(), 0));
  bindBtn("btnInstNudgeReset", () => {
    state.fovOffset.e = 0;
    state.fovOffset.n = 0;
    const ro = document.getElementById("instOffsetReadout");
    if (ro) ro.textContent = `ΔE 0" · ΔN 0"`;
    updateAladinFov(true);
    drawFallbackFov();
    updateFullAladinLink();
  });

  // Sky-Pinned Target Crosshair Controls
  const chToggle = document.getElementById("instShowCrosshair");
  const chRadiusInput = document.getElementById("instCrosshairRadius");
  const chHint = document.getElementById("instCrosshairHint");
  const updateCrosshairHint = () => {
    if (chHint) {
      const r = state.crosshair.radiusArcsec;
      chHint.textContent = r >= 60 ? `${(r / 60).toFixed(2)}'` : `${r.toFixed(0)}" (${(r / 60).toFixed(2)}')`;
    }
  };
  if (chToggle) {
    chToggle.addEventListener("change", (e) => {
      state.crosshair.show = e.target.checked;
      updateAladinFov(true);
    });
  }
  if (chRadiusInput) {
    chRadiusInput.addEventListener("input", (e) => {
      const val = parseFloat(e.target.value);
      if (!isNaN(val) && val > 0) {
        state.crosshair.radiusArcsec = val;
        updateCrosshairHint();
        updateAladinFov(true);
      }
    });
  }
  updateCrosshairHint();

  // View Minimize / Maximize Controls for All Plot Cards
  document.getElementById("btnFloatingMinimize").addEventListener("click", () => {
    if (currentMaximizedCardId) {
      toggleMaximizeCard(currentMaximizedCardId, false);
    }
  });

  document.querySelectorAll(".card-maximize-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const cardId = btn.dataset.card || (btn.closest(".card") && btn.closest(".card").id);
      if (cardId) toggleMaximizeCard(cardId);
    });
  });

  // Generic Card Collapse / Accordion Buttons (compact – / + icons)
  const toggleCardCollapse = (card) => {
    if (!card) return;
    const isCollapsed = card.classList.toggle("is-collapsed");
    const btn = card.querySelector(".card-collapse-btn");
    if (btn) btn.textContent = isCollapsed ? "+" : "–";
  };

  document.querySelectorAll(".card-collapse-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleCardCollapse(btn.closest(".card"));
    });
  });

  document.querySelectorAll(".accordion-header").forEach(hdr => {
    hdr.addEventListener("click", () => {
      toggleCardCollapse(hdr.closest(".card"));
    });
  });

  // Compact Dropdown Menus (Survey, Overlays, Batch Actions)
  const closeAllDropdowns = (exceptMenu = null) => {
    document.querySelectorAll(".dropdown-menu.open").forEach(m => {
      if (m !== exceptMenu) m.classList.remove("open");
    });
  };
  const wireDropdown = (btnId, menuId) => {
    const btn = document.getElementById(btnId);
    const menu = document.getElementById(menuId);
    if (!btn || !menu) return;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = !menu.classList.contains("open");
      closeAllDropdowns(willOpen ? menu : null);
      menu.classList.toggle("open", willOpen);
    });
    menu.addEventListener("click", (e) => {
      // Keep Overlays menu open while toggling multiple chips; close others on item click
      if (menuId === "overlaysDropdownMenu") e.stopPropagation();
    });
  };
  wireDropdown("surveyDropdownBtn", "surveyDropdownMenu");
  wireDropdown("overlaysDropdownBtn", "overlaysDropdownMenu");
  wireDropdown("batchActionsBtn", "batchActionsMenu");
  document.addEventListener("click", () => closeAllDropdowns());

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAllDropdowns();
      if (currentMaximizedCardId) toggleMaximizeCard(currentMaximizedCardId, false);
    }
  });

  // Catalog Toggle Chips inside Overlays Dropdown
  const updateOverlayCount = () => {
    const badge = document.getElementById("overlayCountBadge");
    if (!badge || !state.catalogs) return;
    const count = Object.values(state.catalogs).filter(c => c && c.active).length;
    badge.textContent = String(count);
  };
  const setupChip = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("click", () => {
      state.catalogs[key].active = !state.catalogs[key].active;
      el.classList.toggle("active", state.catalogs[key].active);
      updateOverlayCount();
      reloadCatalogs(key);
    });
  };
  setupChip("chipGaia", "gaia");
  setupChip("chipSimbad", "simbad");
  setupChip("chipTwoMass", "twoMass");
  setupChip("chipPanstarrs", "panstarrs");
  setupChip("chipBatch", "batch");
  updateOverlayCount();

  const reloadBtn = document.getElementById("btnReloadCatalogs");
  if (reloadBtn) reloadBtn.addEventListener("click", reloadCatalogs);
  const magLimitInput = document.getElementById("catalogMagLimit");
  if (magLimitInput) magLimitInput.addEventListener("change", reloadCatalogs);

  // Survey Dropdown Items
  document.querySelectorAll(".btn-survey").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".btn-survey").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.currentSurvey = btn.dataset.survey;
      const lbl = document.getElementById("activeSurveyLabel");
      if (lbl) lbl.textContent = btn.dataset.label || btn.textContent.trim();
      closeAllDropdowns();
      if (state.aladinInstance) {
        state.aladinInstance.setImageSurvey(state.currentSurvey);
      }
      drawFallbackFov();
    });
  });

  // Batch actions
  const btnExportPlotPng = document.getElementById("btnExportPlotPng");
  if (btnExportPlotPng) {
    btnExportPlotPng.addEventListener("click", exportPlotPng);
  }
  const btnBatchAddNew = document.getElementById("btnBatchAddNew");
  if (btnBatchAddNew) {
    btnBatchAddNew.addEventListener("click", addNewBatchTarget);
  }
  const btnBatchRefineSimbad = document.getElementById("btnBatchRefineSimbad");
  if (btnBatchRefineSimbad) {
    btnBatchRefineSimbad.addEventListener("click", refineAllBatchSimbad);
  }
  document.getElementById("btnBatchAddCurrent").addEventListener("click", addCurrentToBatch);
  document.getElementById("btnBatchLoadSample").addEventListener("click", loadSampleBatch);
  document.getElementById("btnBatchClear").addEventListener("click", () => {
    if (state.batchTargets.length === 0) return;
    if (confirm("Clear all targets from the batch observation list?")) {
      state.batchTargets = [];
      editingBatchIdx = null;
      recomputeBatchMetrics();
      renderBatchTable();
      updateCharts();
      saveBatchTargetsToStorage();
      if (state.catalogs && state.catalogs.batch && state.catalogs.batch.active) {
        reloadCatalogs();
        drawFallbackFov();
      }
    }
  });
  document.getElementById("btnBatchImportModal").addEventListener("click", () => {
    document.getElementById("importModal").classList.add("active");
  });
  document.getElementById("btnCloseImportModal").addEventListener("click", () => {
    document.getElementById("importModal").classList.remove("active");
  });
  document.getElementById("btnDoImport").addEventListener("click", executeBatchImport);
  document.getElementById("btnBatchExportCsv").addEventListener("click", exportBatchCsv);

  document.getElementById("plotBatchOverlayToggle").addEventListener("change", (e) => {
    state.plotBatchOverlay = e.target.checked;
    updateCharts();
  });

  // Presets dropdown
  document.getElementById("targetPresetSelect").addEventListener("change", (e) => {
    const idx = parseInt(e.target.value, 10);
    if (!isNaN(idx) && SAMPLE_DOT_CATALOG[idx]) {
      const item = SAMPLE_DOT_CATALOG[idx];
      document.getElementById("targetNameInput").value = item.name;
      document.getElementById("targetRaInput").value = item.ra;
      document.getElementById("targetDecInput").value = item.dec;
      onCoordChange();
    }
  });
}

function shiftDate(deltaDays) {
  if (state.isLiveTracking) setLiveTracking(false);
  const parts = state.dateStr.split("-").map(p => parseInt(p, 10));
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  d.setUTCDate(d.getUTCDate() + deltaDays);
  state.dateStr = d.toISOString().split("T")[0];
  document.getElementById("obsDateInput").value = state.dateStr;
  recalculateAll();
}

function populatePresets() {
  const sel = document.getElementById("targetPresetSelect");
  sel.innerHTML = '<option value="">-- Load Quick Target Preset --</option>';
  SAMPLE_DOT_CATALOG.forEach((item, idx) => {
    const opt = document.createElement("option");
    opt.value = idx;
    opt.textContent = `${item.name} (${item.ra}, ${item.dec})`;
    sel.appendChild(opt);
  });
}

/**
 * SIMBAD / SESAME Core Name Resolver (supports mirrors & name variants)
 */
async function resolveTargetFromSesame(targetName) {
  let cleanName = targetName.replace(/\(.*?\)/g, "").trim();
  if (!cleanName) return { valid: false, error: "Empty name" };

  const variants = [cleanName];
  if (cleanName.includes(" ")) {
    variants.push(cleanName.replace(/\s+/g, ""));
  } else if (/^(GRB|SN|UGC|SDSS|PS|AT)([0-9].*)$/i.test(cleanName)) {
    const match = cleanName.match(/^(GRB|SN|UGC|SDSS|PS|AT)([0-9].*)$/i);
    if (match) variants.push(`${match[1]} ${match[2]}`);
  }

  const mirrors = [
    "https://cds.unistra.fr/cgi-bin/nph-sesame/-oxp/SNV?",
    "https://vizier.cds.unistra.fr/viz-bin/nph-sesame/-oxp/SNV?",
    "https://cdsweb.u-strasbg.fr/cgi-bin/nph-sesame/-oxp/SNV?"
  ];

  for (const nameVar of variants) {
    for (const mirror of mirrors) {
      try {
        const url = `${mirror}${encodeURIComponent(nameVar)}`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 6000);
        const resp = await fetch(url, { signal: controller.signal });
        clearTimeout(timeout);
        if (!resp.ok) continue;

        const text = await resp.text();
        const parser = new DOMParser();
        const xml = parser.parseFromString(text, "text/xml");

        const jpos = xml.querySelector("jpos");
        if (jpos && jpos.textContent) {
          const posStr = jpos.textContent.trim();
          const parts = posStr.split(/\s*([+-].*)/);
          if (parts.length >= 2) {
            const raRes = parseRA(parts[0].trim());
            const decRes = parseDec(parts[1].trim());
            if (raRes.valid && decRes.valid) {
              return {
                valid: true,
                raDeg: raRes.deg,
                decDeg: decRes.deg,
                raHms: degToHms(raRes.deg, ":"),
                decDms: degToDms(decRes.deg, ":")
              };
            }
          }
        }

        const raEl = xml.querySelector("jradeg");
        const decEl = xml.querySelector("jdedeg");
        if (raEl && decEl) {
          const r = parseFloat(raEl.textContent);
          const d = parseFloat(decEl.textContent);
          if (!isNaN(r) && !isNaN(d)) {
            return {
              valid: true,
              raDeg: r,
              decDeg: d,
              raHms: degToHms(r, ":"),
              decDms: degToDms(d, ":")
            };
          }
        }
      } catch (err) {
        // try next
      }
    }
  }

  return { valid: false, error: "Not found in SIMBAD / Sesame" };
}

/**
 * SIMBAD / SESAME Name Resolver
 */
async function resolveSimbad() {
  const name = document.getElementById("targetNameInput").value.trim();
  if (!name) {
    alert("Please enter an object name (e.g. M31, Crab, Vega, NGC 1275)");
    return;
  }

  const btn = document.getElementById("btnResolveSimbad");
  const origText = btn.innerHTML;
  btn.innerHTML = `Resolving...`;
  btn.disabled = true;

  try {
    const res = await resolveTargetFromSesame(name);
    if (res.valid) {
      document.getElementById("targetRaInput").value = res.raHms;
      document.getElementById("targetDecInput").value = res.decDms;
      document.getElementById("targetRaInput").dispatchEvent(new Event("input"));
    } else {
      alert(`Target "${name}" not found in SESAME/SIMBAD. Please enter coordinates manually.`);
    }
  } catch (err) {
    console.error("SIMBAD error:", err);
    alert(`Could not resolve "${name}". Enter RA & Dec manually.`);
  } finally {
    btn.innerHTML = origText;
    btn.disabled = false;
  }
}

/**
 * Single source of truth for live Telescope Limits & active preset constraints
 */
function getTelescopeLimits() {
  const lowerEl = document.getElementById("lowerLimitInput");
  const upperEl = document.getElementById("upperLimitInput");
  const parsedLower = lowerEl ? parseFloat(lowerEl.value) : NaN;
  const parsedUpper = upperEl ? parseFloat(upperEl.value) : NaN;
  let minAlt = !isNaN(parsedLower) && parsedLower >= 0 && parsedLower < 90 ? parsedLower : state.limits.lower;
  let maxAlt = !isNaN(parsedUpper) && parsedUpper > 0 && parsedUpper <= 90 ? parsedUpper : state.limits.upper;
  if (minAlt >= maxAlt) {
    minAlt = state.limits.lower;
    maxAlt = state.limits.upper;
  } else {
    state.limits.lower = minAlt;
    state.limits.upper = maxAlt;
  }
  const isDfot = state.selectedTelescope === "DFOT";
  return {
    minAlt,
    maxAlt,
    maxDec: isDfot ? 75.0 : null,
    label: isDfot ? "DFOT 1.3m" : "DOT 3.6m"
  };
}

/**
 * Recalculate Visibility & Update Views
 */
function recalculateAll() {
  const lim = getTelescopeLimits();
  // Compute timeline for current target
  state.currentTimeline = computeVisibilityTimeline(state.dateStr, state.target, {
    tzOffset: DOT_OBSERVATORY.timezone,
    lowerLimit: lim.minAlt,
    upperLimit: lim.maxAlt,
    maxDec: lim.maxDec
  });

  updateSummaryCards();
  updateCharts();
  drawSkyRadar();
  updateAladinCenter();
  drawFallbackFov();
  
  // Recompute batch targets metrics
  recomputeBatchMetrics();
  renderBatchTable();
}

function formatModeHour(localHour) {
  const isLocal = state.timeMode === "IST";
  const rawH = isLocal
    ? ((localHour % 24) + 24) % 24
    : ((localHour - DOT_OBSERVATORY.timezone) % 24 + 24) % 24;
  const totalMin = Math.round(rawH * 60) % 1440;
  const hh = String(Math.floor(totalMin / 60)).padStart(2, "0");
  const mm = String(totalMin % 60).padStart(2, "0");
  return { str: `${hh}:${mm}`, tz: isLocal ? "IST" : "UT" };
}

/**
 * Extract contiguous observable dark intervals [startLocalHour, endLocalHour]
 * in midnight-centered night order (12:00 -> 12:00) with linear boundary interpolation.
 */
function computeObservableDarkIntervals(tl, lim) {
  if (!tl || !tl.timeline || tl.timeline.length < 2) return [];
  if (lim.maxDec !== null && tl.target && tl.target.dec > lim.maxDec) return [];

  // Midnight-centered order: drop duplicate 24:00 endpoint so 12:00..23:55 -> 00:00..11:55 is seamless
  const base = tl.timeline.slice(0, -1);
  const half = Math.floor(base.length / 2);
  const ordered = base.slice(half).concat(base.slice(0, half));

  const margin = (p) => Math.min(-18.0 - p.sunAlt, p.targetAlt - lim.minAlt, lim.maxAlt - p.targetAlt);
  const nightHour = (p) => (p.localHour < 12 ? p.localHour + 24 : p.localHour);

  const intervals = [];
  let inWin = false;
  let startH = null;

  for (let i = 0; i < ordered.length; i++) {
    const p = ordered[i];
    const m = margin(p);
    const h = nightHour(p);
    const ok = m >= 0;

    if (i === 0) {
      if (ok) {
        inWin = true;
        startH = h;
      }
      continue;
    }

    const prev = ordered[i - 1];
    const pm = margin(prev);
    const ph = nightHour(prev);
    const prevOk = pm >= 0;

    if (!prevOk && ok) {
      const frac = m === pm ? 0 : (0 - pm) / (m - pm);
      startH = ph + Math.max(0, Math.min(1, frac)) * (h - ph);
      inWin = true;
    } else if (prevOk && !ok && inWin) {
      const frac = m === pm ? 0 : (0 - pm) / (m - pm);
      const endH = ph + Math.max(0, Math.min(1, frac)) * (h - ph);
      if (endH - startH > 1 / 120) {
        intervals.push([startH, endH]);
      }
      inWin = false;
      startH = null;
    }
  }

  if (inWin && startH !== null) {
    const lastH = nightHour(ordered[ordered.length - 1]);
    if (lastH - startH > 1 / 120) {
      intervals.push([startH, lastH]);
    }
  }
  return intervals;
}

/**
 * Update Quick Summary KPI Cards
 */
function updateSummaryCards() {
  const tl = state.currentTimeline;
  if (!tl) return;
  const lim = getTelescopeLimits();

  const tr = tl.transit;
  const trFmt = formatModeHour(tr.timeHours);
  const transitStr = `${trFmt.str} ${trFmt.tz}`;

  let trNote = "";
  if (lim.maxDec !== null && state.target.dec > lim.maxDec) {
    trNote = ` · Dec > +${lim.maxDec}°`;
  } else if (tr.alt < lim.minAlt) {
    trNote = ` · Below ${lim.minAlt}°`;
  } else if (tr.alt > lim.maxAlt) {
    trNote = ` · Keyhole >${lim.maxAlt}°`;
  }

  document.getElementById("sumCulminationTime").textContent = transitStr;
  document.getElementById("sumMaxAlt").textContent = `${tr.alt.toFixed(1)}° (X=${tr.airmass.toFixed(2)})${trNote}`;
  document.getElementById("sumDarkHours").textContent =
    lim.maxDec !== null && state.target.dec > lim.maxDec
      ? `0.0 hrs (Dec > +${lim.maxDec}°)`
      : `${tl.darkHoursObservable.toFixed(1)} hrs`;

  const darkWinEl = document.getElementById("sumDarkWindow");
  if (darkWinEl) {
    const intervals = computeObservableDarkIntervals(tl, lim);
    if (intervals.length > 0 && tl.darkHoursObservable > 0) {
      const tz = state.timeMode === "IST" ? "IST" : "UT";
      const parts = intervals.map(([sH, eH]) => `${formatModeHour(sH).str}–${formatModeHour(eH).str}`);
      const winText = `${parts.join(", ")} ${tz}`;
      darkWinEl.textContent = winText;
      darkWinEl.title = `${winText} (Sun < -18°, ${lim.minAlt}°–${lim.maxAlt}°)`;
    } else {
      darkWinEl.textContent = "No dark window in limits";
      darkWinEl.title = `No dark window in limits (Sun < -18°, ${lim.minAlt}°–${lim.maxAlt}°)`;
    }
  }
  
  // Sunset & Sunrise
  const ss = tl.events.sunset;
  const sr = tl.events.sunrise;
  const tz = state.timeMode === "IST" ? "IST" : "UT";
  const ssStr = ss !== null ? formatModeHour(ss).str : "--:--";
  const srStr = sr !== null ? formatModeHour(sr).str : "--:--";
  document.getElementById("sumSunTimes").textContent = `${ssStr} / ${srStr} ${tz}`;

  // Moon info
  const curIdx = Math.min(tl.timeline.length - 1, Math.max(0, Math.floor(state.scrubberHour / (24 / 288))));
  const pt = tl.timeline[curIdx] || tl.timeline[0];
  document.getElementById("sumMoonPhase").textContent = `${(pt.moonPhase * 100).toFixed(0)}% (${pt.moonPhaseName})`;
  document.getElementById("sumMoonDist").textContent = `${pt.moonSep.toFixed(1)}° (${pt.moonSep < 25 ? "Glare Hazard" : "Safe"})`;

  updatePlotHeaderAndLegend(tl, lim, pt);
}

function getObservabilityBadgeMeta(tl, lim) {
  if (!tl || !tl.timeline) return { text: "--", cls: "" };
  if (lim.maxDec !== null && state.target.dec > lim.maxDec) {
    return { text: `NOT OBSERVABLE (DEC > +${lim.maxDec}°)`, cls: "status-none" };
  }
  const isToday = state.dateStr === getCurrentObservatoryDateStr();
  const now = new Date();
  const curUtH = now.getUTCHours() + now.getUTCMinutes() / 60.0 + now.getUTCSeconds() / 3600.0;
  const curIstH = ((curUtH + DOT_OBSERVATORY.timezone) % 24 + 24) % 24;
  const nowIdx = Math.min(tl.timeline.length - 1, Math.max(0, Math.round(curIstH * 12)));
  const nowPt = tl.timeline[nowIdx];

  if (tl.darkHoursObservable >= 0.5) {
    if (isToday && nowPt && nowPt.isObservable) {
      return { text: "OBSERVABLE NOW", cls: "status-now" };
    }
    return { text: "OBSERVABLE TONIGHT", cls: "status-tonight" };
  }

  const margMinAlt = lim.minAlt >= 30 ? 20 : 15;
  const margPts = tl.timeline.filter(p => p.isDarkNight && p.targetAlt >= margMinAlt && p.targetAlt <= lim.maxAlt);
  if (margPts.length * (24 / 288) >= 0.5 || tl.darkHoursObservable > 0) {
    return { text: "MARGINAL", cls: "status-marginal" };
  }
  return { text: "NOT OBSERVABLE", cls: "status-none" };
}

function updatePlotHeaderAndLegend(tl, lim, pt) {
  const banner = document.getElementById("plotTitleBanner");
  const badge = document.getElementById("plotStatusBadge");
  const moonInfo = document.getElementById("legendMoonInfo");
  const meta = getObservabilityBadgeMeta(tl, lim);

  if (banner) {
    banner.textContent = `TARGET ELEVATION & AIR MASS VS TIME — ${state.target.name}  |  Devasthal (${lim.label})`;
  }
  if (badge) {
    badge.textContent = meta.text;
    badge.className = `plot-status-pill ${meta.cls}`;
  }
  if (moonInfo && pt) {
    moonInfo.textContent = `${(pt.moonPhase * 100).toFixed(0)}% illum · Sep ${pt.moonSep.toFixed(0)}°`;
  }
}

function exportPlotPng() {
  const elCanvas = document.getElementById("elevationChartCanvas");
  const moonCanvas = document.getElementById("moonChartCanvas");
  if (!elCanvas || !moonCanvas) return;

  const titleText = document.getElementById("plotTitleBanner")?.textContent || "TARGET ELEVATION & AIR MASS VS TIME";
  const statusText = document.getElementById("plotStatusBadge")?.textContent || "";
  const moonInfo = document.getElementById("legendMoonInfo")?.textContent || "--";

  const w = Math.max(elCanvas.width, moonCanvas.width, 960);
  const scale = w / Math.max(1, elCanvas.clientWidth || 960);
  const headerH = Math.round(36 * scale);
  const footerH = Math.round(34 * scale);
  const elH = Math.round(elCanvas.height * (w / Math.max(1, elCanvas.width)));
  const moonH = Math.round(moonCanvas.height * (w / Math.max(1, moonCanvas.width)));

  const out = document.createElement("canvas");
  out.width = w;
  out.height = headerH + elH + moonH + footerH;
  const ctx = out.getContext("2d");

  ctx.fillStyle = "#0c0f16";
  ctx.fillRect(0, 0, out.width, out.height);

  ctx.fillStyle = "#f8fafc";
  ctx.font = `700 ${Math.round(13 * scale)}px 'Space Grotesk', sans-serif`;
  ctx.textBaseline = "middle";
  ctx.fillText(`${titleText}${statusText ? `  [${statusText}]` : ""}`, Math.round(16 * scale), Math.round(headerH * 0.55));

  ctx.drawImage(elCanvas, 0, headerH, w, elH);
  ctx.drawImage(moonCanvas, 0, headerH + elH, w, moonH);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = `${Math.round(10.5 * scale)}px 'JetBrains Mono', monospace`;
  ctx.fillText(
    `Target: ${state.target.name}  |  Moon (${moonInfo})  |  Sunset/Sunrise (Yellow)  |  Astro Twi -18° (Orange)  |  Now (Green)  |  Date: ${state.dateStr}`,
    Math.round(16 * scale),
    headerH + elH + moonH + Math.round(footerH * 0.5)
  );

  const link = document.createElement("a");
  const safeName = (state.target.name || "Target").replace(/[^a-zA-Z0-9_-]+/g, "_");
  link.download = `${safeName}_Devasthal_${state.dateStr}.png`;
  link.href = out.toDataURL("image/png");
  link.click();
}

/**
 * Chart.js Elevation & Moon Separation Visualization
 */
function ensureAvoidCurvePositioner() {
  if (typeof Chart === "undefined" || !Chart.Tooltip || !Chart.Tooltip.positioners) return;
  if (Chart.Tooltip.positioners.avoidCurve) return;
  Chart.Tooltip.positioners.avoidCurve = function (items) {
    if (!items || !items.length) return false;
    const chartArea = this.chart.chartArea;
    const pt = items[0].element;
    const x = pt.x;
    const y = pt.y;
    if (!chartArea) return { x, y };
    const midY = (chartArea.top + chartArea.bottom) / 2;
    const targetY = y < midY
      ? Math.min(chartArea.bottom - 16, Math.max(y + 58, midY + 12))
      : Math.max(chartArea.top + 16, Math.min(y - 58, midY - 12));
    const offsetX = x < chartArea.left + (chartArea.right - chartArea.left) * 0.58 ? 22 : -22;
    return {
      x: Math.min(chartArea.right - 8, Math.max(chartArea.left + 8, x + offsetX)),
      y: targetY,
    };
  };
}

function formatHourHHMM(hourVal) {
  const norm = ((hourVal % 24) + 24) % 24;
  const totalMin = Math.round(norm * 60) % 1440;
  const hh = String(Math.floor(totalMin / 60)).padStart(2, "0");
  const mm = String(totalMin % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

function drawSharedTwilightAndMarkers(chart, { isMoonPanel = false } = {}) {
  const { ctx, chartArea, scales } = chart;
  const pts = state.plotTimeline;
  const liveTl = state.currentTimeline;
  if (!chartArea || !pts || !pts.length || !liveTl) return;

  const xScale = scales.x;
  const nPts = pts.length;
  const hourToPlotIdx = (localH) => {
    const shifted = ((localH - 12) % 24 + 24) % 24;
    return (shifted / 24.0) * (nPts - 1);
  };

  // Fill entire canvas background so exported/saved PNGs keep #0c0f16
  ctx.save();
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = "#0c0f16";
  ctx.fillRect(0, 0, chart.width, chart.height);
  ctx.restore();

  // Clip strictly to chartArea for all bands and markers
  ctx.save();
  ctx.beginPath();
  ctx.rect(chartArea.left, chartArea.top, chartArea.right - chartArea.left, chartArea.bottom - chartArea.top);
  ctx.clip();

  // Deep night base (#05070d) matching plotter.py
  ctx.fillStyle = "#05070d";
  ctx.fillRect(chartArea.left, chartArea.top, chartArea.right - chartArea.left, chartArea.bottom - chartArea.top);

  // Continuous Daylight + Civil / Nautical / Astronomical twilight shading (merged spans, zero pinstripes)
  const getSunBand = (sunAlt) => {
    if (sunAlt > 0) return "rgba(250, 204, 21, 0.18)";       // Daylight (#facc15, alpha 0.18)
    if (sunAlt > -6) return "rgba(234, 88, 12, 0.17)";       // Civil twilight (0° to -6°)
    if (sunAlt > -12) return "rgba(234, 88, 12, 0.12)";      // Nautical twilight (-6° to -12°)
    if (sunAlt > -18) return "rgba(234, 88, 12, 0.07)";      // Astronomical twilight (-12° to -18°)
    return null;
  };
  let bandStart = 0;
  let bandCol = getSunBand(pts[0].sunAlt);
  for (let i = 1; i <= nPts - 1; i++) {
    const col = i < nPts - 1 ? getSunBand(pts[i].sunAlt) : "__END__";
    if (col !== bandCol) {
      if (bandCol) {
        const x1 = xScale.getPixelForValue(bandStart);
        const x2 = xScale.getPixelForValue(i);
        ctx.fillStyle = bandCol;
        ctx.fillRect(x1, chartArea.top, x2 - x1, chartArea.bottom - chartArea.top);
      }
      bandStart = i;
      bandCol = col;
    }
  }

  const lim = getTelescopeLimits();
  const yScale = scales.y;
  const isNarrow = chart.width < 480;

  if (!isMoonPanel) {
    // Highlight valid dark-sky observable window (Sun < -18° and within telescope limits) via merged spans
    const withinDec = lim.maxDec === null || state.target.dec <= lim.maxDec;
    const isWinOk = (p) => withinDec && p.sunAlt <= -18.0 && p.targetAlt >= lim.minAlt && p.targetAlt <= lim.maxAlt;
    let winStart = null;
    for (let i = 0; i <= nPts - 1; i++) {
      const ok = i < nPts - 1 ? isWinOk(pts[i]) : false;
      if (ok && winStart === null) {
        winStart = i;
      } else if (!ok && winStart !== null) {
        const x1 = xScale.getPixelForValue(winStart);
        const x2 = xScale.getPixelForValue(i);
        ctx.fillStyle = "rgba(90, 185, 252, 0.05)";
        ctx.fillRect(x1, chartArea.top, x2 - x1, chartArea.bottom - chartArea.top);
        ctx.fillStyle = "rgba(56, 189, 248, 0.60)";
        ctx.fillRect(x1, chartArea.top, x2 - x1, 2.5);
        winStart = null;
      }
    }

    // Horizontal limit zones & dashed lines
    const isDfot = state.selectedTelescope === "DFOT" || lim.minAlt >= 30.0;
    const unobsAlt = isDfot ? 20.0 : lim.minAlt;
    const yUnobs = yScale.getPixelForValue(unobsAlt);
    const yObs30 = yScale.getPixelForValue(isDfot ? lim.minAlt : 30.0);
    const obsAltLabel = isDfot ? lim.minAlt : 30.0;

    // Unobservable zone below lower/marginal limit
    if (yUnobs < chartArea.bottom) {
      ctx.fillStyle = "rgba(239, 68, 68, 0.10)";
      ctx.fillRect(chartArea.left, yUnobs, chartArea.right - chartArea.left, chartArea.bottom - yUnobs);
    }

    // Marginal zone (between unobsAlt and obsAltLabel)
    if (unobsAlt < obsAltLabel && yObs30 < yUnobs) {
      ctx.fillStyle = "rgba(245, 158, 11, 0.07)";
      ctx.fillRect(chartArea.left, yObs30, chartArea.right - chartArea.left, yUnobs - yObs30);
    }

    // Observable Limit dashed green line (30° / X=2.00)
    ctx.strokeStyle = "rgba(34, 197, 94, 0.80)";
    ctx.lineWidth = 1.1;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(chartArea.left, yObs30);
    ctx.lineTo(chartArea.right, yObs30);
    ctx.stroke();

    // Marginal / Lower Limit dashed red line
    ctx.strokeStyle = "rgba(239, 68, 68, 0.78)";
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(chartArea.left, yUnobs);
    ctx.lineTo(chartArea.right, yUnobs);
    ctx.stroke();

    ctx.font = isNarrow ? "500 8.5px 'JetBrains Mono', monospace" : "500 9.5px 'JetBrains Mono', monospace";
    ctx.textBaseline = "bottom";
    ctx.textAlign = "left";
    ctx.fillStyle = "#4ade80";
    const obsAm = getAirmass(obsAltLabel);
    const obsText = isNarrow
      ? `Obs (${obsAltLabel.toFixed(0)}° / X=${obsAm < 10 ? obsAm.toFixed(1) : "2.0"})`
      : `Observable Limit (${obsAltLabel.toFixed(0)}° / X=${obsAm < 10 ? obsAm.toFixed(2) : "2.00"})`;
    ctx.fillText(obsText, chartArea.left + 8, yObs30 - 3);

    ctx.fillStyle = "#f87171";
    const margTxt = isDfot
      ? (isNarrow ? "Marginal (20°)" : "Marginal Limit (20°)")
      : (lim.minAlt === 20 ? (isNarrow ? "Marginal (20°)" : "Marginal Limit (20°)") : `Lower (${lim.minAlt.toFixed(0)}°)`);
    ctx.fillText(margTxt, chartArea.left + 8, yUnobs - 3);

    // 3.6m DOT Soft Zenith Keyhole warning band (> maxAlt)
    if (lim.maxAlt < 90.0) {
      const yUpper = yScale.getPixelForValue(lim.maxAlt);
      if (yUpper > chartArea.top) {
        ctx.fillStyle = "rgba(239, 68, 68, 0.11)";
        ctx.fillRect(chartArea.left, chartArea.top, chartArea.right - chartArea.left, yUpper - chartArea.top);
      }
      ctx.strokeStyle = "rgba(239, 68, 68, 0.82)";
      ctx.lineWidth = 1.1;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(chartArea.left, yUpper);
      ctx.lineTo(chartArea.right, yUpper);
      ctx.stroke();

      ctx.fillStyle = "#f87171";
      const khLabel = isNarrow
        ? `Keyhole (${lim.maxAlt.toFixed(0)}°)`
        : `Upper Limit (${lim.maxAlt.toFixed(0)}° DOT Keyhole)`;
      if (yUpper - chartArea.top >= 8) {
        ctx.textBaseline = "bottom";
        ctx.fillText(khLabel, chartArea.left + 8, yUpper - 2);
      } else {
        ctx.textBaseline = "top";
        ctx.fillText(khLabel, chartArea.left + 8, yUpper + 3);
      }
    }

    // 1.3m DFOT Dec > +75° clear notice
    if (lim.maxDec !== null && state.target.dec > lim.maxDec) {
      const warnTxt = `⚠ Dec ${state.target.dec >= 0 ? "+" : ""}${state.target.dec.toFixed(1)}° exceeds 1.3m DFOT limit (+${lim.maxDec}°)`;
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      const tw = ctx.measureText(warnTxt).width;
      const bx = Math.max(chartArea.left + 8, (chartArea.left + chartArea.right - tw - 16) / 2);
      const by = chartArea.top + 8;
      ctx.fillStyle = "rgba(127, 29, 29, 0.88)";
      ctx.fillRect(bx, by, tw + 16, 20);
      ctx.strokeStyle = "rgba(239, 68, 68, 0.7)";
      ctx.setLineDash([]);
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, tw + 16, 20);
      ctx.fillStyle = "#fecaca";
      ctx.textBaseline = "middle";
      ctx.fillText(warnTxt, bx + 8, by + 10);
    }
  } else {
    // Moon separation warning bands (<25° glare hazard)
    const warnDeg = 25.0;
    const y0 = yScale.getPixelForValue(0);
    const yWarn = yScale.getPixelForValue(warnDeg);
    const yMod = yScale.getPixelForValue(55.0);

    ctx.fillStyle = "rgba(239, 68, 68, 0.14)";
    ctx.fillRect(chartArea.left, yWarn, chartArea.right - chartArea.left, y0 - yWarn);
    ctx.fillStyle = "rgba(245, 158, 11, 0.08)";
    ctx.fillRect(chartArea.left, yMod, chartArea.right - chartArea.left, yWarn - yMod);

    ctx.strokeStyle = "rgba(239, 68, 68, 0.80)";
    ctx.lineWidth = 1.05;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(chartArea.left, yWarn);
    ctx.lineTo(chartArea.right, yWarn);
    ctx.stroke();
  }

  // Vertical twilight boundary lines (Sunset, Astro Dusk, Astro Dawn, Sunrise)
  const plotTl = state.plotTimelineObj || liveTl;
  const vlines = [
    { h: plotTl.events.sunset, col: "rgba(250, 204, 21, 0.88)", dash: [5, 4], label: "Sunset ", yAlt: 84.0, align: "right" },
    { h: plotTl.events.astroDusk, col: "rgba(251, 146, 60, 0.88)", dash: [2, 3], label: " Astro Dusk", yAlt: 58.0, align: "left" },
    { h: plotTl.events.astroDawn, col: "rgba(251, 146, 60, 0.88)", dash: [2, 3], label: "Astro Dawn ", yAlt: 58.0, align: "right" },
    { h: plotTl.events.sunrise, col: "rgba(250, 204, 21, 0.88)", dash: [5, 4], label: " Sunrise", yAlt: 84.0, align: "left" }
  ];

  vlines.forEach((v) => {
    if (v.h === null || v.h === undefined) return;
    const xPos = xScale.getPixelForValue(hourToPlotIdx(v.h));
    ctx.strokeStyle = v.col;
    ctx.lineWidth = isMoonPanel ? 1.0 : 1.15;
    ctx.setLineDash(v.dash);
    ctx.beginPath();
    ctx.moveTo(xPos, chartArea.top);
    ctx.lineTo(xPos, chartArea.bottom);
    ctx.stroke();

    if (!isMoonPanel && !isNarrow) {
      ctx.fillStyle = v.col;
      ctx.font = "500 9.5px 'JetBrains Mono', monospace";
      ctx.textAlign = v.align;
      ctx.textBaseline = "top";
      const yTxt = yScale.getPixelForValue(v.yAlt);
      ctx.fillText(v.label, xPos, yTxt);
    }
  });

  // Vertical "Now" marker line (only when viewing tonight's date)
  const isToday = state.dateStr === getCurrentObservatoryDateStr();
  if (isToday) {
    const now = new Date();
    const curUtH = now.getUTCHours() + now.getUTCMinutes() / 60.0 + now.getUTCSeconds() / 3600.0;
    const curIstH = ((curUtH + DOT_OBSERVATORY.timezone) % 24 + 24) % 24;
    const curX = xScale.getPixelForValue(hourToPlotIdx(curIstH));

    ctx.strokeStyle = "rgba(16, 185, 129, 0.92)";
    ctx.lineWidth = isMoonPanel ? 1.3 : 1.5;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(curX, chartArea.top);
    ctx.lineTo(curX, chartArea.bottom);
    ctx.stroke();

    if (!isMoonPanel) {
      const placeLeft = curX > chartArea.right - 44;
      ctx.font = "700 9.5px 'JetBrains Mono', monospace";
      const badgeW = 28;
      const badgeH = 15;
      const bx = placeLeft ? curX - badgeW - 4 : curX + 4;
      const by = chartArea.bottom - badgeH - 5;
      ctx.fillStyle = "rgba(6, 78, 59, 0.88)";
      ctx.fillRect(bx, by, badgeW, badgeH);
      ctx.strokeStyle = "rgba(16, 185, 129, 0.7)";
      ctx.lineWidth = 0.9;
      ctx.strokeRect(bx, by, badgeW, badgeH);
      ctx.fillStyle = "#34d399";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Now", bx + badgeW / 2, by + badgeH / 2 + 0.5);
    }
  }

  ctx.restore();
}

function drawPlotAfterDatasets(chart, { isMoonPanel = false } = {}) {
  const { ctx, chartArea, scales } = chart;
  const pts = state.plotTimeline;
  const liveTl = state.currentTimeline;
  if (!chartArea || !pts || !pts.length || !liveTl) return;

  const xScale = scales.x;
  const yScale = scales.y;
  const nPts = pts.length;
  const hourToPlotIdx = (localH) => {
    const shifted = ((localH - 12) % 24 + 24) % 24;
    return (shifted / 24.0) * (nPts - 1);
  };

  // Crisp 4-sided spine border (#1e293b) matching plotter.py
  ctx.save();
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  ctx.strokeRect(chartArea.left, chartArea.top, chartArea.right - chartArea.left, chartArea.bottom - chartArea.top);

  const plotTl = state.plotTimelineObj || liveTl;
  if (!isMoonPanel && plotTl.transit && plotTl.transit.alt > 0 && plotTl.transit.alt <= 90) {
    const tr = plotTl.transit;
    const xTr = xScale.getPixelForValue(hourToPlotIdx(tr.timeHours));
    const yTr = yScale.getPixelForValue(tr.alt);
    if (xTr >= chartArea.left && xTr <= chartArea.right && yTr >= chartArea.top && yTr <= chartArea.bottom) {
      // Peak dot
      ctx.beginPath();
      ctx.arc(xTr, yTr, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = "#05070d";
      ctx.fill();
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Peak label pill (place cleanly below peak when near top/keyhole/sunset, else above)
      const trTime = formatHourHHMM(tr.timeHours);
      const peakLabel = `Peak ${tr.alt.toFixed(1)}° (${trTime} IST)`;
      ctx.font = "600 9.5px 'JetBrains Mono', monospace";
      const tw = ctx.measureText(peakLabel).width;
      const boxW = tw + 10;
      const boxH = 15;
      const boxX = Math.max(chartArea.left + 4, Math.min(xTr - boxW / 2, chartArea.right - boxW - 4));
      const nearTopOrKeyhole = tr.alt >= 73.0 || (yTr - boxH - 6 < chartArea.top + 16);
      const boxY = nearTopOrKeyhole ? yTr + 9 : yTr - boxH - 6;

      ctx.fillStyle = "rgba(12, 15, 22, 0.90)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
      ctx.lineWidth = 0.9;
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeRect(boxX, boxY, boxW, boxH);
      ctx.fillStyle = "#bae6fd";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(peakLabel, boxX + boxW / 2, boxY + boxH / 2 + 0.5);
    }
  }

  // Scrubber indicator (dashed brass line only when user is scrubbing/playing/non-today; dot always shown)
  const isToday = state.dateStr === getCurrentObservatoryDateStr();
  const showScrubLine = !state.isLiveTracking || state.isPlaying || !isToday;
  const idxF = hourToPlotIdx(state.scrubberHour);
  const idx = Math.min(nPts - 1, Math.max(0, Math.round(idxF)));
  const pt = pts[idx];
  const xPos = xScale.getPixelForValue(idxF);

  if (showScrubLine) {
    ctx.strokeStyle = "#eab308";
    ctx.lineWidth = 1.3;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(xPos, chartArea.top);
    ctx.lineTo(xPos, chartArea.bottom);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (!isMoonPanel) {
    const alt = pt.targetAlt;
    if (alt >= 0 && alt <= 90) {
      const yPos = yScale.getPixelForValue(alt);
      ctx.beginPath();
      ctx.arc(xPos, yPos, 6, 0, Math.PI * 2);
      ctx.fillStyle = showScrubLine ? "rgba(234, 179, 8, 0.25)" : "rgba(16, 185, 129, 0.28)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(xPos, yPos, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = showScrubLine ? "#fde047" : "#34d399";
      ctx.fill();
      ctx.strokeStyle = "#05070d";
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    if (showScrubLine) {
      const scrubFmt = formatModeHour(state.scrubberHour);
      const altTxt = alt >= 0
        ? `Alt ${alt.toFixed(1)}° · X=${pt.targetAirmass < 20 ? pt.targetAirmass.toFixed(2) : "∞"}`
        : `Below Horizon (${alt.toFixed(1)}°)`;
      const pillText = `${scrubFmt.str} ${scrubFmt.tz} · ${altTxt}`;
      ctx.font = "500 9.5px 'JetBrains Mono', monospace";
      const tw = ctx.measureText(pillText).width;
      const boxW = tw + 12;
      const boxH = 17;
      let boxX = xPos + 6;
      if (boxX + boxW > chartArea.right - 4) boxX = xPos - boxW - 6;
      boxX = Math.max(chartArea.left + 4, Math.min(boxX, chartArea.right - boxW - 4));
      const boxY = chartArea.top + 6;

      ctx.fillStyle = "rgba(12, 15, 22, 0.94)";
      ctx.strokeStyle = "rgba(234, 179, 8, 0.72)";
      ctx.lineWidth = 1;
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeRect(boxX, boxY, boxW, boxH);
      ctx.fillStyle = "#fde047";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(pillText, boxX + 6, boxY + boxH / 2 + 0.5);
    }
  } else {
    const yPos = yScale.getPixelForValue(pt.moonSep);
    ctx.beginPath();
    ctx.arc(xPos, yPos, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = showScrubLine ? "#fde047" : "#34d399";
    ctx.fill();
    ctx.strokeStyle = "#05070d";
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // Interactive Vertical Hover Crosshair
  const active = chart.tooltip && chart.tooltip._active;
  if (active && active.length > 0) {
    const hx = active[0].element.x;
    if (hx >= chartArea.left && hx <= chartArea.right) {
      ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, chartArea.top);
      ctx.lineTo(hx, chartArea.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  ctx.restore();
}

function updateCharts() {
  ensureAvoidCurvePositioner();
  const tl = state.currentTimeline;
  if (!tl) return;

  const lim = getTelescopeLimits();
  // Compute a continuous 24h night profile (12:00 on dateStr -> 12:00 next day) so curves never jump at 00:00
  const nightTl = computeVisibilityTimeline(state.dateStr, state.target, {
    tzOffset: DOT_OBSERVATORY.timezone,
    lowerLimit: lim.minAlt,
    upperLimit: lim.maxAlt,
    maxDec: lim.maxDec,
    startLocalHour: 12.0
  });

  const orderedTimeline = nightTl.timeline;
  state.plotTimeline = orderedTimeline;
  state.plotTimelineObj = nightTl;

  // Bottom X-axis labels always in IST (HH:MM) matching plotter.py, Top X-axis in UTC
  const timeLabels = orderedTimeline.map(p => formatHourHHMM(p.localHour));
  const targetAltData = orderedTimeline.map(p => p.targetAlt);
  const moonAltData = orderedTimeline.map(p => p.moonAlt);
  const sunAltData = orderedTimeline.map(p => p.sunAlt);
  const moonSepData = orderedTimeline.map(p => p.moonSep);

  const observatoryPlotPlugin = {
    id: "observatoryPlotPlugin",
    beforeDraw: (chart) => drawSharedTwilightAndMarkers(chart, { isMoonPanel: false }),
    afterDatasetsDraw: (chart) => drawPlotAfterDatasets(chart, { isMoonPanel: false })
  };

  // Primary Elevation Datasets (matching plotter.py curve palette)
  const datasets = [
    {
      label: `${state.target.name} (Elevation)`,
      data: targetAltData,
      borderColor: "#5ab9fc",
      backgroundColor: (context) => {
        const { ctx, chartArea } = context.chart;
        if (!chartArea) return "rgba(90, 185, 252, 0.09)";
        const grad = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
        grad.addColorStop(0, "rgba(90, 185, 252, 0.14)");
        grad.addColorStop(1, "rgba(90, 185, 252, 0.02)");
        return grad;
      },
      borderWidth: 2.3,
      pointRadius: 0,
      pointHoverRadius: 4.5,
      pointHoverBackgroundColor: "#5ab9fc",
      pointHoverBorderColor: "#05070d",
      pointHoverBorderWidth: 1.5,
      tension: 0.12,
      fill: "origin",
      yAxisID: "y"
    },
    {
      label: "Moon Elevation",
      data: moonAltData,
      borderColor: "rgba(148, 163, 184, 0.80)",
      borderWidth: 1.35,
      borderDash: [5, 4],
      pointRadius: 0,
      pointHoverRadius: 3.5,
      tension: 0.1,
      yAxisID: "y"
    },
    {
      label: "Sun Elevation",
      data: sunAltData,
      borderColor: "rgba(250, 204, 21, 0.45)",
      borderWidth: 1.0,
      borderDash: [2, 2],
      pointRadius: 0,
      tension: 0.1,
      hidden: true,
      yAxisID: "y"
    }
  ];

  // Overlay batch targets if option enabled
  if (state.plotBatchOverlay && state.batchTargets.length > 0) {
    const palette = ["#fbbf24", "#34d399", "#f472b6", "#a78bfa", "#fb7185", "#2dd4bf"];
    state.batchTargets.forEach((t, i) => {
      if (t.name === state.target.name) return;
      const tTimeline = computeVisibilityTimeline(state.dateStr, t, {
        tzOffset: DOT_OBSERVATORY.timezone,
        lowerLimit: lim.minAlt,
        upperLimit: lim.maxAlt,
        maxDec: lim.maxDec,
        startLocalHour: 12.0
      });
      datasets.push({
        label: t.name,
        data: tTimeline.timeline.map(p => p.targetAlt),
        borderColor: palette[i % palette.length],
        borderWidth: 1.5,
        pointRadius: 0,
        tension: 0.1,
        yAxisID: "y"
      });
    });
  }

  const desktopIstTicks = [24, 48, 72, 96, 120, 144, 168, 192, 216, 240, 264, 288];
  const mobileIstTicks = [24, 72, 120, 168, 216, 264];
  const desktopUtcTicks = [18, 42, 66, 90, 114, 138, 162, 186, 210, 234, 258, 282];
  const mobileUtcTicks = [18, 66, 114, 162, 210, 258];

  const elCanvas = document.getElementById("elevationChartCanvas");
  if (!elevationChart) {
    elevationChart = new Chart(elCanvas, {
      type: "line",
      data: { labels: timeLabels, datasets: datasets },
      plugins: [observatoryPlotPlugin],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 220 },
        interaction: { mode: "index", intersect: false },
        scales: {
          x: {
            position: "bottom",
            grid: { color: "rgba(28, 34, 48, 0.6)", lineWidth: 0.7 },
            border: { color: "#1e293b", width: 0.8 },
            afterBuildTicks: (axis) => {
              const indices = axis.chart.width < 520 ? mobileIstTicks : desktopIstTicks;
              axis.ticks = indices.map(v => ({ value: v }));
            },
            ticks: {
              color: "#94a3b8",
              font: { family: "'JetBrains Mono', monospace", size: 9.5 },
              maxRotation: 0,
              autoSkip: false,
              callback: (val) => timeLabels[val] || ""
            },
            title: { display: false }
          },
          xUtc: {
            type: "linear",
            position: "top",
            min: 0,
            max: 288,
            grid: { drawOnChartArea: false },
            border: { color: "#1e293b", width: 0.8 },
            afterBuildTicks: (axis) => {
              const indices = axis.chart.width < 520 ? mobileUtcTicks : desktopUtcTicks;
              axis.ticks = indices.map(v => ({ value: v }));
            },
            ticks: {
              color: "#94a3b8",
              font: { family: "'JetBrains Mono', monospace", size: 9 },
              maxRotation: 0,
              autoSkip: false,
              callback: (val) => {
                const utH = ((6.5 + val / 12.0) % 24 + 24) % 24;
                const hh = Math.round(utH) % 24;
                return `${String(hh).padStart(2, "0")}:00`;
              }
            },
            title: {
              display: true,
              text: "Time (UTC)",
              color: "#94a3b8",
              font: { family: "'Space Grotesk', sans-serif", size: 9.5 },
              padding: { bottom: 2 }
            }
          },
          y: {
            min: 0,
            max: 90,
            grid: { color: "rgba(28, 34, 48, 0.6)", lineWidth: 0.7 },
            border: { color: "#1e293b", width: 0.8 },
            ticks: {
              stepSize: 10,
              color: "#94a3b8",
              font: { family: "'JetBrains Mono', monospace", size: 9.5 },
              callback: (v) => `${v}°`
            },
            title: {
              display: true,
              text: "Elevation (degrees)",
              color: "#38bdf8",
              font: { family: "'Space Grotesk', sans-serif", size: 10.5, weight: "bold" }
            }
          },
          yAirmass: {
            position: "right",
            min: 0,
            max: 90,
            grid: { drawOnChartArea: false },
            border: { color: "#1e293b", width: 0.8 },
            afterBuildTicks: (axis) => {
              axis.ticks = [20, 30, 45, 60, 75, 90].map(v => ({ value: v }));
            },
            ticks: {
              color: "#94a3b8",
              font: { family: "'JetBrains Mono', monospace", size: 9 },
              autoSkip: false,
              callback: (alt) => {
                const air = getAirmass(alt);
                return air < 20 ? `X=${air.toFixed(2)}` : "";
              }
            },
            title: {
              display: true,
              text: "Airmass (Sec z)",
              color: "#94a3b8",
              font: { family: "'Space Grotesk', sans-serif", size: 10 }
            }
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            position: "avoidCurve",
            caretPadding: 14,
            backgroundColor: "rgba(12, 15, 22, 0.96)",
            titleColor: "#5ab9fc",
            bodyColor: "#e2e8f0",
            borderColor: "#334155",
            borderWidth: 1,
            padding: 10,
            titleFont: { family: "'JetBrains Mono', monospace", size: 11, weight: "bold" },
            bodyFont: { family: "'JetBrains Mono', monospace", size: 10 },
            callbacks: {
              title: (items) => {
                const pts = state.plotTimeline || orderedTimeline;
                const pt = pts[items[0].dataIndex];
                if (!pt) return "";
                return `${formatHourHHMM(pt.localHour)} IST  ·  ${formatHourHHMM(pt.utHour)} UTC`;
              },
              label: () => null,
              afterBody: (items) => {
                const pts = state.plotTimeline || orderedTimeline;
                const pt = pts[items[0].dataIndex];
                if (!pt) return [];
                const lim = getTelescopeLimits();
                const amStr = pt.targetAlt > 0 && pt.targetAirmass < 50 ? `X=${pt.targetAirmass.toFixed(2)}` : "Below Horizon";
                const paStr = pt.parallacticAngle !== undefined ? `${pt.parallacticAngle >= 0 ? "+" : ""}${pt.parallacticAngle.toFixed(1)}°` : "--";
                let status = "Observable (Dark & In Limits)";
                if (lim.maxDec !== null && state.target.dec > lim.maxDec) {
                  status = `Unobservable (Dec > +${lim.maxDec}°)`;
                } else if (pt.sunAlt > -18.0) {
                  status = `Twilight / Day (Sun ${pt.sunAlt.toFixed(1)}°)`;
                } else if (pt.targetAlt > lim.maxAlt) {
                  status = `Zenith Keyhole (>${lim.maxAlt}°)`;
                } else if (pt.targetAlt < lim.minAlt) {
                  status = `High Airmass / Low (<${lim.minAlt}°)`;
                }
                return [
                  `Target Alt: ${pt.targetAlt.toFixed(1)}°  |  ${amStr}`,
                  `Azimuth:    ${pt.targetAz.toFixed(1)}°  |  PA: ${paStr}`,
                  `Moon Alt:   ${pt.moonAlt.toFixed(1)}°  |  Sep: ${pt.moonSep.toFixed(1)}°`,
                  `Status:     ${status}`
                ];
              }
            }
          }
        }
      }
    });
  } else {
    elevationChart.data.labels = timeLabels;
    elevationChart.data.datasets = datasets;
    elevationChart.update();
  }

  // Moon Angular Separation Chart
  updateMoonChart(timeLabels, moonSepData);
}

function updateMoonChart(timeLabels, moonSepData) {
  const canvas = document.getElementById("moonChartCanvas");
  const desktopIstTicks = [24, 48, 72, 96, 120, 144, 168, 192, 216, 240, 264, 288];
  const mobileIstTicks = [24, 72, 120, 168, 216, 264];

  const moonSepPlugin = {
    id: "moonSepZones",
    beforeDraw: (chart) => drawSharedTwilightAndMarkers(chart, { isMoonPanel: true }),
    afterDatasetsDraw: (chart) => drawPlotAfterDatasets(chart, { isMoonPanel: true })
  };

  const datasets = [
    {
      label: "Angular Separation from Moon",
      data: moonSepData,
      borderColor: "#f59e0b",
      borderWidth: 2.0,
      pointRadius: 0,
      pointHoverRadius: 3.5,
      tension: 0.1,
      fill: false
    }
  ];

  if (!moonChart) {
    moonChart = new Chart(canvas, {
      type: "line",
      data: { labels: timeLabels, datasets: datasets },
      plugins: [moonSepPlugin],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 220 },
        interaction: { mode: "index", intersect: false },
        scales: {
          x: {
            grid: { color: "rgba(28, 34, 48, 0.6)", lineWidth: 0.7 },
            border: { color: "#1e293b", width: 0.8 },
            afterBuildTicks: (axis) => {
              const indices = axis.chart.width < 520 ? mobileIstTicks : desktopIstTicks;
              axis.ticks = indices.map(v => ({ value: v }));
            },
            ticks: {
              color: "#94a3b8",
              font: { family: "'JetBrains Mono', monospace", size: 9 },
              maxRotation: 0,
              autoSkip: false,
              callback: (val) => timeLabels[val] || ""
            },
            title: {
              display: true,
              text: "Time of Day (IST - Local Time)",
              color: "#94a3b8",
              font: { family: "'Space Grotesk', sans-serif", size: 9.5 },
              padding: { top: 2 }
            }
          },
          y: {
            min: 0,
            max: 180,
            grid: { color: "rgba(28, 34, 48, 0.6)", lineWidth: 0.7 },
            border: { color: "#1e293b", width: 0.8 },
            afterFit: (axis) => {
              if (elevationChart && elevationChart.scales && elevationChart.scales.y) {
                axis.width = Math.max(axis.width, elevationChart.scales.y.width);
              }
            },
            ticks: {
              stepSize: 60,
              color: "#94a3b8",
              font: { family: "'JetBrains Mono', monospace", size: 8.5 },
              callback: (v) => `${v}°`
            },
            title: {
              display: true,
              text: "Moon Dist.",
              color: "#f59e0b",
              font: { family: "'Space Grotesk', sans-serif", size: 9.5, weight: "bold" }
            }
          },
          ySpacer: {
            position: "right",
            min: 0,
            max: 180,
            grid: { display: false },
            border: { display: false },
            ticks: { display: false },
            afterFit: (axis) => {
              if (elevationChart && elevationChart.scales && elevationChart.scales.yAirmass) {
                axis.width = elevationChart.scales.yAirmass.width;
              }
            }
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            position: "avoidCurve",
            caretPadding: 10,
            backgroundColor: "rgba(12, 15, 22, 0.96)",
            titleColor: "#f59e0b",
            bodyColor: "#e2e8f0",
            borderColor: "#334155",
            borderWidth: 1,
            titleFont: { family: "'JetBrains Mono', monospace", size: 10.5 },
            bodyFont: { family: "'JetBrains Mono', monospace", size: 10 },
            callbacks: {
              title: (items) => {
                const pts = state.plotTimeline;
                if (!pts || !items.length) return "";
                const pt = pts[items[0].dataIndex];
                if (!pt) return "";
                return `${formatHourHHMM(pt.localHour)} IST  ·  ${formatHourHHMM(pt.utHour)} UTC`;
              },
              label: (item) => `Moon Distance: ${item.raw.toFixed(1)}°${item.raw < 25 ? " (Glare Hazard)" : ""}`
            }
          }
        }
      }
    });
  } else {
    moonChart.data.labels = timeLabels;
    moonChart.data.datasets = datasets;
    moonChart.update();
  }
}

/**
 * Polar Alt-Az Sky Radar (Matching left panel of user screenshot)
 */
function drawSkyRadar() {
  const canvas = document.getElementById("skyRadarCanvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const displayW = canvas.clientWidth || 380;
  const displayH = canvas.clientHeight || displayW;
  const pixelW = Math.round(displayW * dpr);
  const pixelH = Math.round(displayH * dpr);

  // Maintain perfectly fixed canvas dimensions during Play animation (prevent size jitter)
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
  }

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const W = displayW;
  const H = displayH;
  const cx = W / 2;
  const cy = H / 2;
  const radius = Math.max(40, Math.min(cx, cy) - 16); // fills ~88% of card height cleanly

  ctx.clearRect(0, 0, W, H);

  // Projection helper: Alt-Az to (x, y)
  // Zenith (alt = 90) -> center (0, 0)
  // Horizon (alt = 0)  -> r = radius
  // Azimuth:
  // In user's screenshot: N is Top (0°), E is Right (90°), S is Bottom (180°), W is Left (270°)
  const isTelescopeView = state.radarProjection === "telescope";

  const altAzToXY = (alt, az) => {
    const r = radius * ((90.0 - Math.max(0, alt)) / 90.0);
    // Angle in standard math coordinates:
    // If N is Top: 0° is up (-Y)
    // If E is Right: 90° is +X
    let theta;
    if (isTelescopeView) {
      // East Right: x = r * sin(az), y = -r * cos(az)
      theta = (az - 90) * RAD;
      return {
        x: cx + r * Math.sin(az * RAD),
        y: cy - r * Math.cos(az * RAD)
      };
    } else {
      // Astronomical view (looking up): North Up, East Left
      return {
        x: cx - r * Math.sin(az * RAD),
        y: cy - r * Math.cos(az * RAD)
      };
    }
  };

  // 1. Draw Outer Sky Dome Background (Obsidian & Brass)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  grad.addColorStop(0, "#171a20");
  grad.addColorStop(0.68, "#0e1014");
  grad.addColorStop(1, "#08090b");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = "rgba(210, 207, 154, 0.28)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 2. Altitude Rings (30°, 60°, limits)
  const drawRing = (alt, color, dash = [], label = "") => {
    const r = radius * ((90.0 - alt) / 90.0);
    ctx.strokeStyle = color;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 2 * Math.PI);
    ctx.stroke();

    if (label) {
      ctx.fillStyle = color;
      ctx.font = "9px 'JetBrains Mono', monospace";
      ctx.fillText(label, cx + 4, cy - r + 11);
    }
  };

  drawRing(60, "rgba(255, 255, 255, 0.08)", [2, 3], "60°");
  drawRing(30, "rgba(255, 255, 255, 0.08)", [2, 3], "30°");

  // Altitude Limit Rings (Muted danger coral, read from live getTelescopeLimits)
  const lim = getTelescopeLimits();
  drawRing(lim.minAlt, "rgba(201, 93, 78, 0.55)", [4, 4], `${lim.minAlt}° Limit`);
  if (lim.maxAlt < 90) {
    drawRing(lim.maxAlt, "rgba(201, 93, 78, 0.60)", [3, 3], `Zenith (${lim.maxAlt}°)`);
  }

  // Crosshairs & Cardinal Directions
  ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
  ctx.setLineDash([2, 4]);
  ctx.beginPath();
  ctx.moveTo(cx, cy - radius);
  ctx.lineTo(cx, cy + radius);
  ctx.moveTo(cx - radius, cy);
  ctx.lineTo(cx + radius, cy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Compass Labels (Warm Parchment, tight offset)
  ctx.font = "700 10.5px 'Space Grotesk', sans-serif";
  ctx.fillStyle = "#D2CF9A";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("N", cx, cy - radius - 9);
  ctx.fillText("S", cx, cy + radius + 9);
  if (isTelescopeView) {
    ctx.fillText("E", cx + radius + 9, cy);
    ctx.fillText("W", cx - radius - 9, cy);
  } else {
    ctx.fillText("W", cx + radius + 9, cy);
    ctx.fillText("E", cx - radius - 9, cy);
  }

  // 3. Constellations & Bright Stars Overlay
  if (state.showConstellations && state.currentTimeline) {
    const curIdx = Math.min(state.currentTimeline.timeline.length - 1, Math.max(0, Math.floor(state.scrubberHour / (24 / 288))));
    const pt = state.currentTimeline.timeline[curIdx] || state.currentTimeline.timeline[0];
    const lst = pt.lst;
    const lat = DOT_OBSERVATORY.lat;

    ctx.save();
    // Constellation lines
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1;
    SKY_CONSTELLATIONS.forEach(constell => {
      constell.lines.forEach(line => {
        const c1 = raDecToAltAz(line[0][0], line[0][1], lst, lat);
        const c2 = raDecToAltAz(line[1][0], line[1][1], lst, lat);
        if (c1.alt > 0 && c2.alt > 0) {
          const p1 = altAzToXY(c1.alt, c1.az);
          const p2 = altAzToXY(c2.alt, c2.az);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
      });
    });

    // Bright Stars
    BRIGHT_STARS.forEach(star => {
      const c = raDecToAltAz(star.ra, star.dec, lst, lat);
      if (c.alt > 5) {
        const p = altAzToXY(c.alt, c.az);
        ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
        ctx.beginPath();
        const rStar = Math.max(1.5, 3.5 - star.mag * 0.8);
        ctx.arc(p.x, p.y, rStar, 0, 2 * Math.PI);
        ctx.fill();

        ctx.font = "8px sans-serif";
        ctx.fillStyle = "rgba(148, 163, 184, 0.6)";
        ctx.textAlign = "left";
        ctx.fillText(star.name, p.x + 4, p.y - 2);
      }
    });
    ctx.restore();
  }

  // 4. Target Diurnal Trajectory Loop (Muted dashed + glowing observable arc)
  if (state.currentTimeline) {
    // Full above-horizon path (subtle dashed)
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    let started = false;
    state.currentTimeline.timeline.forEach(p => {
      if (p.targetAlt >= 0) {
        const xy = altAzToXY(p.targetAlt, p.targetAz);
        if (!started) { ctx.moveTo(xy.x, xy.y); started = true; }
        else { ctx.lineTo(xy.x, xy.y); }
      } else {
        started = false;
      }
    });
    ctx.stroke();
    ctx.restore();

    // Observable arc (above lower limit & below zenith limit) with soft parchment glow
    ctx.save();
    ctx.strokeStyle = "#D2CF9A";
    ctx.lineWidth = 2.0;
    ctx.shadowColor = "rgba(210, 207, 154, 0.45)";
    ctx.shadowBlur = 8;
    ctx.beginPath();
    let obsStarted = false;
    const withinDec = lim.maxDec === null || state.target.dec <= lim.maxDec;
    state.currentTimeline.timeline.forEach(p => {
      if (withinDec && p.targetAlt >= lim.minAlt && p.targetAlt <= lim.maxAlt) {
        const xy = altAzToXY(p.targetAlt, p.targetAz);
        if (!obsStarted) { ctx.moveTo(xy.x, xy.y); obsStarted = true; }
        else { ctx.lineTo(xy.x, xy.y); }
      } else {
        obsStarted = false;
      }
    });
    ctx.stroke();
    ctx.restore();

    // 5. Current Scrubber Positions: Target, Sun, Moon
    const curIdx = Math.min(state.currentTimeline.timeline.length - 1, Math.max(0, Math.floor(state.scrubberHour / (24 / 288))));
    const curPt = state.currentTimeline.timeline[curIdx] || state.currentTimeline.timeline[0];

    // Sun Marker
    if (curPt.sunAlt >= -12) {
      const sunXY = altAzToXY(curPt.sunAlt, curPt.targetAz);
      ctx.fillStyle = "#D4A34A";
      ctx.beginPath();
      ctx.arc(sunXY.x, sunXY.y, 5.5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = "#9A7E3B";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Moon Marker
    if (curPt.moonAlt >= 0) {
      const moonXY = altAzToXY(curPt.moonAlt, (curPt.targetAz + curPt.moonSep) % 360);
      ctx.fillStyle = "#B4B8C0";
      ctx.beginPath();
      ctx.arc(moonXY.x, moonXY.y, 4.5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = "#7E8590";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Target Marker (Glowing parchment/brass dot)
    if (curPt.targetAlt >= 0) {
      const tgtXY = altAzToXY(curPt.targetAlt, curPt.targetAz);

      ctx.save();
      ctx.shadowColor = "rgba(210, 207, 154, 0.7)";
      ctx.shadowBlur = 10;
      ctx.fillStyle = "#D2CF9A";
      ctx.beginPath();
      ctx.arc(tgtXY.x, tgtXY.y, 5.2, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = "#9A7E3B";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // Target Label
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.fillStyle = "#D2CF9A";
      ctx.textAlign = "left";
      ctx.fillText(`${state.target.name} (${curPt.targetAlt.toFixed(1)}°)`, tgtXY.x + 8, tgtXY.y + 4);
    }
  }

  ctx.restore();
  ctx.restore();
}

/**
 * Scrubber Display, Live Tracking & Animation
 */
function getCurrentObservatoryDateStr(now = new Date()) {
  const localMs = now.getTime() + DOT_OBSERVATORY.timezone * 3600000;
  return new Date(localMs).toISOString().split("T")[0];
}

function updateNowButtonUI() {
  const btn = document.getElementById("btnScrubberNow");
  if (!btn) return;
  btn.classList.toggle("is-live", Boolean(state.isLiveTracking));
  btn.setAttribute("aria-pressed", state.isLiveTracking ? "true" : "false");
  btn.title = state.isLiveTracking
    ? "Live tracking active (click to snap to current time)"
    : "Live tracking paused (click to resume real-time tracking)";
}

function stopPlayAnimation() {
  const btn = document.getElementById("btnPlayPause");
  if (state.playInterval) {
    clearInterval(state.playInterval);
    state.playInterval = null;
  }
  state.isPlaying = false;
  if (btn) {
    btn.innerHTML = `Play`;
    btn.classList.remove("btn-accent");
  }
}

function syncToLiveNow() {
  const now = new Date();
  const todayDate = getCurrentObservatoryDateStr(now);
  const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60.0 + now.getUTCSeconds() / 3600.0;
  state.scrubberHour = ((utcHours + DOT_OBSERVATORY.timezone) % 24 + 24) % 24;

  const scrubber = document.getElementById("timeScrubber");
  if (scrubber) scrubber.value = state.scrubberHour.toFixed(2);

  if (state.dateStr !== todayDate) {
    state.dateStr = todayDate;
    const dateInput = document.getElementById("obsDateInput");
    if (dateInput) dateInput.value = todayDate;
    recalculateAll();
  }
  updateScrubberDisplay();
  drawSkyRadar();
}

function setLiveTracking(enabled, { syncNow = false } = {}) {
  state.isLiveTracking = Boolean(enabled);
  if (state.liveInterval) {
    clearInterval(state.liveInterval);
    state.liveInterval = null;
  }
  if (state.isLiveTracking) {
    if (state.isPlaying) stopPlayAnimation();
    if (syncNow) syncToLiveNow();
    state.liveInterval = setInterval(() => {
      if (state.isLiveTracking) syncToLiveNow();
    }, 1000);
  }
  updateNowButtonUI();
}

function updateScrubberDisplay() {
  const fmt = formatModeHour(state.scrubberHour);
  const disp = document.getElementById("scrubberTimeDisplay");
  if (disp) disp.textContent = `${fmt.str} ${fmt.tz}`;
  if (elevationChart) elevationChart.update("none");
  if (moonChart) moonChart.update("none");
}

function togglePlay() {
  const btn = document.getElementById("btnPlayPause");
  if (state.isPlaying) {
    stopPlayAnimation();
  } else {
    if (state.isLiveTracking) setLiveTracking(false);
    state.isPlaying = true;
    btn.innerHTML = `Pause`;
    btn.classList.add("btn-accent");
    state.playInterval = setInterval(() => {
      state.scrubberHour = (state.scrubberHour + 0.15) % 24;
      document.getElementById("timeScrubber").value = state.scrubberHour.toFixed(2);
      updateScrubberDisplay();
      drawSkyRadar();
    }, 100);
  }
}

/**
 * Aladin Lite v3 & Instrument FOV Footprint Overlay
 */
function initAladinLite() {
  const container = document.getElementById("aladinLiteContainer");
  const fallback = document.getElementById("fallbackFovCanvas");

  if (typeof A === "undefined") {
    // Aladin Lite script not loaded or offline
    console.warn("Aladin Lite CDN not available, using high-accuracy canvas field simulator.");
    container.style.display = "none";
    fallback.style.display = "block";
    drawFallbackFov();
    return;
  }

  try {
    A.init.then(() => {
      state.aladinInstance = A.aladin("#aladinLiteContainer", {
        survey: state.currentSurvey,
        fov: 0.35, // default ~20 arcmin
        target: `${state.target.ra} ${state.target.dec}`,
        reticleColor: "#D2CF9A",
        showReticle: true,
        showLayersControl: true,
        showZoomControl: true,
        showFullscreenControl: false // disabled in favor of our dedicated minimize/maximize controls
      });

      updateAladinFov();
      reloadCatalogs();
    });
  } catch (err) {
    console.error("Aladin initialization error:", err);
    container.style.display = "none";
    fallback.style.display = "block";
    drawFallbackFov();
  }
}

function updateAladinCenter() {
  if (state.aladinInstance) {
    state.aladinInstance.gotoRaDec(state.target.ra, state.target.dec);
    updateAladinFov();
    reloadCatalogs();
  }
  drawFallbackFov();
}

/**
 * View Maximize / Minimize & Collapse Controls for All Plot Cards
 */
let currentMaximizedCardId = null;

function toggleMaximizeCard(cardId, forceState) {
  const card = document.getElementById(cardId);
  if (!card) return;
  const floatingBtn = document.getElementById("btnFloatingMinimize");
  const maxBtn = card.querySelector(".card-maximize-btn");

  const isMax = card.classList.contains("is-maximized");
  const willMaximize = forceState !== undefined ? forceState : !isMax;

  // Clear any existing maximized card first
  document.querySelectorAll(".card.is-maximized").forEach(c => {
    c.classList.remove("is-maximized");
    const btn = c.querySelector(".card-maximize-btn");
    if (btn) {
      btn.innerHTML = "⤢ Full View";
      btn.classList.add("btn-accent");
      btn.classList.remove("btn-primary");
    }
  });

  if (willMaximize) {
    card.classList.add("is-maximized");
    currentMaximizedCardId = cardId;
    document.body.style.overflow = "hidden";
    if (floatingBtn) floatingBtn.style.display = "flex";
    if (maxBtn) {
      maxBtn.innerHTML = "⤓ Minimize View";
      maxBtn.classList.remove("btn-accent");
      maxBtn.classList.add("btn-primary");
    }
  } else {
    card.classList.remove("is-maximized");
    currentMaximizedCardId = null;
    document.body.style.overflow = "";
    if (floatingBtn) floatingBtn.style.display = "none";
    if (maxBtn) {
      maxBtn.innerHTML = "⤢ Full View";
      maxBtn.classList.add("btn-accent");
      maxBtn.classList.remove("btn-primary");
    }
  }

  // Immediately resize charts synchronously to prevent horizontal scroll blowouts
  if (elevationChart) elevationChart.resize();
  if (moonChart) moonChart.resize();

  // Trigger resize on charts / radar canvas / Aladin Lite
  const handleCardResize = () => {
    if (elevationChart) elevationChart.resize();
    if (moonChart) moonChart.resize();
    drawSkyRadar();
    if (state.aladinInstance) {
      if (typeof state.aladinInstance.recalculateView === "function") {
        state.aladinInstance.recalculateView();
      }
      if (typeof state.aladinInstance.viewRecalculate === "function") {
        state.aladinInstance.viewRecalculate();
      }
      updateAladinFov();
    }
    drawFallbackFov();
    window.dispatchEvent(new Event("resize"));
  };

  setTimeout(handleCardResize, 50);
  setTimeout(handleCardResize, 200);
}

function toggleMaximizeFov(forceState) {
  toggleMaximizeCard("fovCard", forceState);
}

function toggleCollapseFov() {
  const card = document.getElementById("fovCard");
  const collapseBtn = document.getElementById("btnCollapseFov");
  const isCollapsed = card.classList.toggle("is-collapsed");
  if (collapseBtn) {
    collapseBtn.textContent = isCollapsed ? "+ Expand" : "_ Minimize";
  }
}

/**
 * Astronomical Catalogue Overlays (Gaia DR3, SIMBAD, 2MASS, Pan-STARRS, Batch)
 */
function reloadCatalogs(onlyKey = null) {
  if (!state.aladinInstance || typeof A === "undefined" || !window.DOTCatalogs) {
    updateCatalogHud();
    drawFallbackFov();
    return;
  }

  const inst = state.instruments[state.selectedInstrument];
  const radiusDeg = Math.max(0.12, (inst.fovW / 60.0) * 1.3);
  const raDeg = state.target.ra;
  const decDeg = state.target.dec;
  const magEl = document.getElementById("catalogMagLimit");
  const magLimit = (magEl && parseFloat(magEl.value)) || 18;

  const removeLayer = (catObj) => {
    if (catObj.instance) {
      try { state.aladinInstance.removeLayer(catObj.instance); } catch (_) {}
      catObj.instance = null;
    }
  };

  const loadRemoteCatalog = async (stateKey, catKey, fetchFn, { name, color, sourceSize }) => {
    const catObj = state.catalogs[stateKey];
    removeLayer(catObj);
    if (!catObj.active) {
      DOTCatalogs.abortCatalog(catKey);
      catObj.status = "";
      updateCatalogHud();
      return;
    }
    const { signal, reqId } = DOTCatalogs.beginCatalogRequest(catKey);
    catObj.status = "Loading…";
    updateCatalogHud();
    try {
      const res = await fetchFn(signal);
      if (signal.aborted || !DOTCatalogs.isCurrentRequest(catKey, reqId)) return;
      const sources = Array.isArray(res) ? res : (res.sources || []);
      const mirrorTag = res && res.mirror ? ` (${res.mirror})` : "";
      removeLayer(catObj);
      const layer = DOTCatalogs.createSafeCatalogLayer(A, {
        name,
        color,
        sourceSize,
        sources,
        showMagLabel: true,
      });
      state.aladinInstance.addCatalog(layer);
      catObj.instance = layer;
      catObj.status = sources.length > 0 ? `${sources.length}${mirrorTag}` : `0 in Mag cut${mirrorTag}`;
    } catch (err) {
      if (signal.aborted || !DOTCatalogs.isCurrentRequest(catKey, reqId) || (err && err.name === "AbortError")) return;
      console.warn(`${name} catalog fetch failed:`, err);
      catObj.status = "Offline · Retry";
    }
    updateCatalogHud();
  };

  if (!onlyKey || onlyKey === "gaia") {
    loadRemoteCatalog(
      "gaia",
      "gaia",
      (signal) => DOTCatalogs.fetchVizierSources("gaia", raDeg, decDeg, radiusDeg, magLimit, { signal }),
      { name: "Gaia DR3", color: "#00d2ff", sourceSize: 8 }
    );
  }
  if (!onlyKey || onlyKey === "simbad") {
    loadRemoteCatalog(
      "simbad",
      "simbad",
      (signal) => DOTCatalogs.fetchSimbadSources(raDeg, decDeg, radiusDeg, { signal }),
      { name: "SIMBAD", color: "#10b981", sourceSize: 10 }
    );
  }
  if (!onlyKey || onlyKey === "twoMass") {
    loadRemoteCatalog(
      "twoMass",
      "twoMass",
      (signal) => DOTCatalogs.fetchVizierSources("twoMass", raDeg, decDeg, radiusDeg, magLimit, { signal }),
      { name: "2MASS", color: "#e05252", sourceSize: 8 }
    );
  }
  if (!onlyKey || onlyKey === "panstarrs") {
    loadRemoteCatalog(
      "panstarrs",
      "ps1",
      (signal) => DOTCatalogs.fetchVizierSources("ps1", raDeg, decDeg, radiusDeg, magLimit, { signal }),
      { name: "Pan-STARRS", color: "#ec4899", sourceSize: 8 }
    );
  }

  // 5. Batch Targets Catalog Overlay
  if (!onlyKey || onlyKey === "batch") {
    if (state.catalogs.batch.active && state.batchTargets.length > 0) {
      removeLayer(state.catalogs.batch);
      try {
        const batchCat = A.catalog({ name: "Batch Targets", color: "#eab308", sourceSize: 12, shape: "cross" });
        state.batchTargets.forEach(t => {
          batchCat.addSources([A.source(t.ra, t.dec, { name: t.name, transit: t.transit ? t.transit.alt.toFixed(1) + "°" : "" })]);
        });
        state.aladinInstance.addCatalog(batchCat);
        state.catalogs.batch.instance = batchCat;
        state.catalogs.batch.status = `${state.batchTargets.length}`;
      } catch (e) {
        console.warn("Batch catalog error:", e);
      }
    } else {
      removeLayer(state.catalogs.batch);
      state.catalogs.batch.status = "";
    }
  }

  updateCatalogHud();
  drawFallbackFov();
}

function updateCatalogHud() {
  const statusEl = document.getElementById("catalogStatusText");
  if (!statusEl) return;
  const activeList = [];
  const fmtChip = (label, catObj) => (catObj.status ? `${label}: ${catObj.status}` : label);
  if (state.catalogs.gaia.active) activeList.push(fmtChip("Gaia", state.catalogs.gaia));
  if (state.catalogs.simbad.active) activeList.push(fmtChip("SIMBAD", state.catalogs.simbad));
  if (state.catalogs.twoMass.active) activeList.push(fmtChip("2MASS", state.catalogs.twoMass));
  if (state.catalogs.panstarrs.active) activeList.push(fmtChip("PS1", state.catalogs.panstarrs));
  if (state.catalogs.batch.active) activeList.push(fmtChip("Batch", state.catalogs.batch));

  statusEl.textContent = activeList.length > 0 ? activeList.join(" · ") : "None";
}

function updateAladinFov(preserveView = false) {
  if (!state.aladinInstance) return;

  const inst = state.instruments[state.selectedInstrument];
  if (!inst) return;

  // Clear previous overlay
  if (state.aladinOverlay) {
    state.aladinInstance.removeOverlay(state.aladinOverlay);
  }

  // Create graphic overlay (warm brass/parchment)
  const overlay = A.graphicOverlay({ color: "#D2CF9A", lineWidth: 2 });
  state.aladinOverlay = overlay;
  state.aladinInstance.addOverlay(overlay);

  // Convert FOV box corners (in degrees) centered at offset FoV center
  syncInstrumentHud(inst);
  const offE = (state.fovOffset && state.fovOffset.e) || 0;
  const offN = (state.fovOffset && state.fovOffset.n) || 0;
  const decFov = state.target.dec + offN / 3600.0;
  const cosDecFov = Math.max(1e-6, Math.cos(decFov * RAD));
  const raFov = state.target.ra + (offE / 3600.0) / cosDecFov;
  const cosDec = Math.max(1e-6, Math.cos(state.target.dec * RAD));

  const halfW = (inst.fovW / 60.0) / 2.0;
  const halfH = (inst.fovH / 60.0) / 2.0;
  const paRad = (inst.pa || 0) * RAD;

  const rotate = (dx, dy) => {
    const cosP = Math.cos(paRad);
    const sinP = Math.sin(paRad);
    return {
      dRa: (dx * cosP + dy * sinP) / cosDecFov,
      dDec: -dx * sinP + dy * cosP
    };
  };

  const c1 = rotate(-halfW, -halfH);
  const c2 = rotate(halfW, -halfH);
  const c3 = rotate(halfW, halfH);
  const c4 = rotate(-halfW, halfH);

  const polyCoords = [
    [raFov + c1.dRa, decFov + c1.dDec],
    [raFov + c2.dRa, decFov + c2.dDec],
    [raFov + c3.dRa, decFov + c3.dDec],
    [raFov + c4.dRa, decFov + c4.dDec],
    [raFov + c1.dRa, decFov + c1.dDec]
  ];

  overlay.add(A.polygon(polyCoords, { color: "#D2CF9A", lineWidth: 2, fillColor: "rgba(154, 126, 59, 0.08)" }));

  // Draw slit if applicable (muted gold line)
  if (inst.hasSlit && inst.showSlit !== false && inst.slitLen > 0) {
    const slitHalfL = (inst.slitLen / 60.0) / 2.0;
    const s1 = rotate(0, -slitHalfL);
    const s2 = rotate(0, slitHalfL);
    overlay.add(A.polyline([
      [raFov + s1.dRa, decFov + s1.dDec],
      [raFov + s2.dRa, decFov + s2.dDec]
    ], { color: "#9A7E3B", lineWidth: 3 }));
  }

  // Draw sky-pinned target crosshair (circle + 4 open reticle ticks locked to target RA/Dec)
  if (state.crosshair && state.crosshair.show && state.crosshair.radiusArcsec > 0) {
    const ra0 = state.target.ra;
    const dec0 = state.target.dec;
    const rDeg = state.crosshair.radiusArcsec / 3600.0;
    const inner = rDeg * 0.45;
    const outer = rDeg * 1.45;
    const chColor = "#f07178";

    overlay.add(A.circle(ra0, dec0, rDeg, { color: chColor, lineWidth: 1.8 }));
    overlay.add(A.polyline([[ra0, dec0 + inner], [ra0, dec0 + outer]], { color: chColor, lineWidth: 1.8 }));
    overlay.add(A.polyline([[ra0, dec0 - inner], [ra0, dec0 - outer]], { color: chColor, lineWidth: 1.8 }));
    overlay.add(A.polyline([[ra0 + inner / cosDec, dec0], [ra0 + outer / cosDec, dec0]], { color: chColor, lineWidth: 1.8 }));
    overlay.add(A.polyline([[ra0 - inner / cosDec, dec0], [ra0 - outer / cosDec, dec0]], { color: chColor, lineWidth: 1.8 }));
  }

  // Set appropriate view zoom (skip when user is only refining crosshair/overlay)
  if (!preserveView) {
    state.aladinInstance.setFov((inst.fovW / 60.0) * 2.2);
  }
}

/**
 * Fallback Interactive Canvas FOV Simulator (Works 100% offline)
 */
function drawFallbackFov() {
  const canvas = document.getElementById("fallbackFovCanvas");
  if (!canvas || canvas.style.display === "none") return;

  const ctx = canvas.getContext("2d");
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  canvas.width = rect.width * dpr;
  const canvasHeight = Math.max(360, rect.height || 360);
  canvas.height = canvasHeight * dpr;
  ctx.scale(dpr, dpr);

  const W = rect.width;
  const H = canvasHeight;
  const cx = W / 2;
  const cy = H / 2;

  ctx.clearRect(0, 0, W, H);

  // Dark sky background
  ctx.fillStyle = "#040711";
  ctx.fillRect(0, 0, W, H);

  // Background mock stars with deterministic seed
  ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
  for (let i = 0; i < 60; i++) {
    const sx = ((i * 123.456 + state.target.ra * 20) % W);
    const sy = ((i * 789.012 + state.target.dec * 20) % H);
    const sz = (i % 3) * 0.7 + 0.8;
    ctx.beginPath();
    ctx.arc(sx, sy, sz, 0, 2 * Math.PI);
    ctx.fill();
  }

  // Draw Catalog Overlay Sources on Canvas
  if (state.catalogs.gaia.active) {
    // Synthetic Gaia stars around field
    ctx.fillStyle = "#00d2ff";
    for (let i = 0; i < 15; i++) {
      const gx = cx + Math.sin(i * 1.7) * (W * 0.35);
      const gy = cy + Math.cos(i * 2.3) * (H * 0.35);
      ctx.beginPath();
      ctx.arc(gx, gy, 3, 0, 2 * Math.PI);
      ctx.fill();
    }
  }

  if (state.catalogs.simbad.active) {
    ctx.fillStyle = "#10b981";
    ctx.fillRect(cx + 40, cy - 35, 6, 6);
    ctx.fillRect(cx - 50, cy + 60, 6, 6);
  }

  if (state.catalogs.batch.active && state.batchTargets.length > 0) {
    ctx.strokeStyle = "#eab308";
    ctx.lineWidth = 1.5;
    state.batchTargets.slice(0, 5).forEach((t, i) => {
      const bx = cx + (i - 2) * 50;
      const by = cy + (i % 2 === 0 ? -40 : 40);
      ctx.beginPath();
      ctx.moveTo(bx - 4, by);
      ctx.lineTo(bx + 4, by);
      ctx.moveTo(bx, by - 4);
      ctx.lineTo(bx, by + 4);
      ctx.stroke();
    });
  }

  // Instrument parameters
  const inst = state.instruments[state.selectedInstrument];
  if (!inst) return;

  // Scale: pixels per arcmin
  const pxPerArcmin = Math.min((W * 0.6) / inst.fovW, (H * 0.6) / inst.fovH);
  const boxW = inst.fovW * pxPerArcmin;
  const boxH = inst.fovH * pxPerArcmin;
  const paRad = (inst.pa || 0) * RAD;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-paRad);

  // FOV Rectangle
  ctx.strokeStyle = "#00d2ff";
  ctx.lineWidth = 2;
  ctx.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);
  ctx.fillStyle = "rgba(0, 210, 255, 0.05)";
  ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);

  // Slit if applicable (yellow/amber line)
  if (inst.hasSlit && inst.showSlit !== false && inst.slitLen > 0) {
    const slitLenPx = inst.slitLen * pxPerArcmin;
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -slitLenPx / 2);
    ctx.lineTo(0, slitLenPx / 2);
    ctx.stroke();

    ctx.font = "9px monospace";
    ctx.fillStyle = "#f59e0b";
    ctx.fillText(`Slit: ${inst.slitLen}' × ${inst.slitWidth}"`, 6, 0);
  }

  ctx.restore();

  // Target Crosshairs (Fixed celestial center)
  ctx.strokeStyle = "rgba(239, 68, 68, 0.8)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - 15, cy);
  ctx.lineTo(cx + 15, cy);
  ctx.moveTo(cx, cy - 15);
  ctx.lineTo(cx, cy + 15);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, 2 * Math.PI);
  ctx.stroke();

  // Orientation Compass (North / East)
  const compX = 40;
  const compY = 50;
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 1.5;
  // North Arrow
  ctx.beginPath();
  ctx.moveTo(compX, compY);
  ctx.lineTo(compX, compY - 25);
  ctx.stroke();
  ctx.fillText("N", compX - 4, compY - 30);
  // East Arrow
  ctx.beginPath();
  ctx.moveTo(compX, compY);
  ctx.lineTo(compX - 25, compY);
  ctx.stroke();
  ctx.fillText("E", compX - 35, compY + 4);

  // Scale bar (1 arcmin or 10 arcsec)
  const barArcmin = inst.fovW > 2 ? 1.0 : 0.1666; // 1' or 10"
  const barLenPx = barArcmin * pxPerArcmin;
  const barX = W - barLenPx - 20;
  const barY = H - 25;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(barX, barY);
  ctx.lineTo(barX + barLenPx, barY);
  ctx.moveTo(barX, barY - 4);
  ctx.lineTo(barX, barY + 4);
  ctx.moveTo(barX + barLenPx, barY - 4);
  ctx.lineTo(barX + barLenPx, barY + 4);
  ctx.stroke();

  ctx.fillStyle = "#fff";
  ctx.font = "10px monospace";
  ctx.fillText(barArcmin >= 1 ? `${barArcmin.toFixed(0)} arcmin` : `${(barArcmin * 60).toFixed(0)} arcsec`, barX, barY - 8);

  // HUD text
  document.getElementById("instHudFov").textContent = `${inst.fovW.toFixed(2)}' × ${inst.fovH.toFixed(2)}'`;
  document.getElementById("instHudPA").textContent = `${inst.pa || 0}°`;
}

function formatFovDim(arcmin) {
  if (!Number.isFinite(arcmin)) return "--";
  return arcmin < 1.0 ? `${Number((arcmin * 60).toFixed(1))}"` : `${Number(arcmin.toFixed(2))}'`;
}

function getActiveInstrumentLabel() {
  const sel = document.getElementById("instrumentSelect");
  const key = (sel && sel.value) || state.selectedInstrument || "";
  const SHORT_LABELS = {
    ADFOSC: "ADFOSC",
    CCD4K: "4K×4K IMAGER",
    TANSPEC: "TANSPEC",
    TIRCAM2: "TIRCAM2",
    DOTIFS: "DOTIFS",
    DFOT_2K: "2K×2K CCD",
    CUSTOM: "Custom"
  };
  if (SHORT_LABELS[key]) return SHORT_LABELS[key];
  if (sel && sel.selectedOptions && sel.selectedOptions[0]) {
    const raw = sel.selectedOptions[0].textContent || "";
    const cleaned = raw.replace(/^(DOT|DFOT):\s*/i, "").replace(/\s*\(.*$/, "").trim();
    if (cleaned) return cleaned;
  }
  return key || "Custom";
}

function updateFullAladinLink() {
  const link = document.getElementById("btnOpenFullAladin");
  if (!link) return;
  const sel = document.getElementById("instrumentSelect");
  const activeKey = (sel && sel.value) || state.selectedInstrument;
  const inst = state.instruments[activeKey] || state.instruments[state.selectedInstrument] || {};
  const instLabel = getActiveInstrumentLabel();
  const chInput = document.getElementById("instCrosshairRadius");
  const chRadius = (state.crosshair && !state.crosshair.show)
    ? 0
    : ((chInput && parseFloat(chInput.value)) || (state.crosshair && state.crosshair.radiusArcsec) || 15);
  const params = new URLSearchParams({
    ra: Number(state.target.ra || 0).toFixed(6),
    dec: Number(state.target.dec || 0).toFixed(6),
    name: state.target.name || "Target",
    inst: instLabel,
    fovW: Number(inst.fovW || 13.6).toFixed(4),
    fovH: Number(inst.fovH || 13.6).toFixed(4),
    pa: String(inst.pa || 0),
    slit: inst.hasSlit && inst.showSlit ? "1" : "0",
    slitLen: Number(inst.slitLen || 0).toFixed(3),
    crosshair: String(chRadius),
    offE: String((state.fovOffset && state.fovOffset.e) || 0),
    offN: String((state.fovOffset && state.fovOffset.n) || 0),
    survey: state.currentSurvey || "P/DSS2/color"
  });
  link.href = `aladin.html?${params.toString()}`;
}

function syncInstrumentHud(inst) {
  if (!inst) return;
  const instLabel = getActiveInstrumentLabel();
  const fovText = `${formatFovDim(inst.fovW)} × ${formatFovDim(inst.fovH)}`;
  const hudFov = document.getElementById("instHudFov");
  if (hudFov) hudFov.textContent = fovText;
  const hudPa = document.getElementById("instHudPA");
  if (hudPa) hudPa.textContent = `${inst.pa || 0}°`;
  const hudName = document.getElementById("hudInstName");
  if (hudName) hudName.textContent = instLabel;
  const instSum = document.getElementById("instSummary");
  if (instSum) {
    instSum.textContent = `${instLabel} · ${formatFovDim(inst.fovW)} · PA ${inst.pa || 0}°`;
  }
  updateFullAladinLink();
}

function updateInstrumentUI() {
  const inst = state.instruments[state.selectedInstrument];
  if (!inst) return;

  document.getElementById("instTypeLabel").textContent = inst.type;
  document.getElementById("instFovW").value = inst.fovW;
  document.getElementById("instFovH").value = inst.fovH;
  document.getElementById("instPA").value = inst.pa || 0;
  document.getElementById("instPADisplay").textContent = `${inst.pa || 0}°`;
  syncInstrumentHud(inst);

  const slitRow = document.getElementById("slitControlsRow");
  if (inst.hasSlit) {
    slitRow.style.display = "flex";
    document.getElementById("instSlitLen").value = inst.slitLen;
    document.getElementById("instSlitWidth").value = inst.slitWidth;
  } else {
    slitRow.style.display = "none";
  }
}

function onInstParamsChange() {
  const inst = state.instruments[state.selectedInstrument];
  if (!inst) return;

  inst.fovW = parseFloat(document.getElementById("instFovW").value) || inst.fovW;
  inst.fovH = parseFloat(document.getElementById("instFovH").value) || inst.fovH;
  inst.pa = parseFloat(document.getElementById("instPA").value) || 0;
  syncInstrumentHud(inst);

  if (inst.hasSlit) {
    inst.slitLen = parseFloat(document.getElementById("instSlitLen").value) || inst.slitLen;
    inst.slitWidth = parseFloat(document.getElementById("instSlitWidth").value) || inst.slitWidth;
  }

  updateAladinFov();
  drawFallbackFov();
  if (state.catalogs && state.catalogs.twoMass && state.catalogs.twoMass.active) {
    reloadCatalogs();
  }
}

/**
 * Batch Target Manager, Persistence & Table
 */
const BATCH_STORAGE_KEY = "dot_devasthal_batch_targets_v3";

function saveBatchTargetsToStorage() {
  try {
    const serialized = state.batchTargets.map(t => ({
      name: t.name,
      ra: t.ra,
      dec: t.dec,
      raHms: t.raHms,
      decDms: t.decDms
    }));
    localStorage.setItem(BATCH_STORAGE_KEY, JSON.stringify(serialized));
  } catch (err) {
    console.warn("Could not save batch targets to localStorage:", err);
  }
}

function loadBatchTargetsFromStorage() {
  try {
    const raw = localStorage.getItem(BATCH_STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const isOldAutoSample =
          parsed.length === SAMPLE_DOT_CATALOG.length &&
          parsed.every((p, i) => p && p.name === SAMPLE_DOT_CATALOG[i].name);
        if (isOldAutoSample) {
          localStorage.removeItem(BATCH_STORAGE_KEY);
          return false;
        }
        state.batchTargets = parsed.map(item => {
          const raRes = parseRA(item.ra !== undefined ? item.ra : item.raHms);
          const decRes = parseDec(item.dec !== undefined ? item.dec : item.decDms);
          const raDeg = raRes.valid ? raRes.deg : (parseFloat(item.ra) || 0);
          const decDeg = decRes.valid ? decRes.deg : (parseFloat(item.dec) || 0);
          return {
            name: item.name || "Target",
            ra: raDeg,
            dec: decDeg,
            raHms: item.raHms || degToHms(raDeg, ":"),
            decDms: item.decDms || degToDms(decDeg, ":")
          };
        });
        recomputeBatchMetrics();
        renderBatchTable();
        return true;
      }
    }
  } catch (err) {
    console.warn("Could not load batch targets from localStorage:", err);
  }
  return false;
}

function loadSampleBatch() {
  state.batchTargets = SAMPLE_DOT_CATALOG.map(item => {
    const raRes = parseRA(item.ra);
    const decRes = parseDec(item.dec);
    return {
      name: item.name,
      ra: raRes.deg,
      dec: decRes.deg,
      raHms: degToHms(raRes.deg, ":"),
      decDms: degToDms(decRes.deg, ":")
    };
  });
  recomputeBatchMetrics();
  renderBatchTable();
  updateCharts();
  saveBatchTargetsToStorage();
}

function addCurrentToBatch() {
  const existingIdx = state.batchTargets.findIndex(t => t.name === state.target.name);
  if (existingIdx >= 0) {
    state.batchTargets[existingIdx] = {
      name: state.target.name,
      ra: state.target.ra,
      dec: state.target.dec,
      raHms: state.target.raHms,
      decDms: state.target.decDms
    };
  } else {
    state.batchTargets.push({
      name: state.target.name,
      ra: state.target.ra,
      dec: state.target.dec,
      raHms: state.target.raHms,
      decDms: state.target.decDms
    });
  }
  recomputeBatchMetrics();
  renderBatchTable();
  updateCharts();
  saveBatchTargetsToStorage();
  if (state.catalogs && state.catalogs.batch && state.catalogs.batch.active) {
    reloadCatalogs();
    drawFallbackFov();
  }
}

function recomputeBatchMetrics() {
  const lim = getTelescopeLimits();
  state.batchTargets.forEach(t => {
    const tl = computeVisibilityTimeline(state.dateStr, t, {
      tzOffset: DOT_OBSERVATORY.timezone,
      lowerLimit: lim.minAlt,
      upperLimit: lim.maxAlt,
      maxDec: lim.maxDec
    });
    t.transit = tl.transit;
    t.darkHours = tl.darkHoursObservable;

    // Status grade
    if (t.darkHours >= 4.0 && t.transit.airmass <= 1.5) {
      t.status = "Optimal";
      t.badgeClass = "badge-optimal";
    } else if (t.darkHours >= 1.5) {
      t.status = "Good";
      t.badgeClass = "badge-good";
    } else if (t.darkHours > 0) {
      t.status = "Marginal";
      t.badgeClass = "badge-marginal";
    } else {
      t.status = "Unobservable";
      t.badgeClass = "badge-unobservable";
    }
  });
}

let editingBatchIdx = null;

function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function renderBatchTable() {
  const tbody = document.getElementById("batchTableBody");
  tbody.innerHTML = "";

  state.batchTargets.forEach((t, idx) => {
    const tr = document.createElement("tr");
    const isActive = t.name === state.target.name;
    const isEditing = editingBatchIdx === idx;

    tr.className = (isActive ? "active-row " : "") + (isEditing ? "editing-row" : "");
    if (!isEditing) {
      tr.setAttribute("title", "Click to inspect · Double-click to edit");
      tr.onclick = () => focusBatchTarget(idx);
      tr.ondblclick = () => startBatchEdit(idx);
    }

    const trTime = t.transit ? `${Math.floor(t.transit.timeHours)}:${String(Math.floor((t.transit.timeHours % 1) * 60)).padStart(2, "0")}` : "--:--";
    const maxAlt = t.transit ? `${t.transit.alt.toFixed(1)}°` : "--";
    const airmass = t.transit ? t.transit.airmass.toFixed(2) : "--";
    const moonDist = t.transit ? `${t.transit.moonSep.toFixed(0)}°` : "--";

    if (isEditing) {
      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td>
          <input type="text" id="editBatchName_${idx}" class="batch-edit-input" value="${escapeHtml(t.name)}" placeholder="Target Name" onkeydown="handleBatchEditKey(event, ${idx})" style="width: 140px; font-weight: bold;">
        </td>
        <td>
          <input type="text" id="editBatchRa_${idx}" class="batch-edit-input" value="${escapeHtml(t.raHms)}" placeholder="hh mm ss or deg" onkeydown="handleBatchEditKey(event, ${idx})" style="width: 110px;">
        </td>
        <td>
          <input type="text" id="editBatchDec_${idx}" class="batch-edit-input" value="${escapeHtml(t.decDms)}" placeholder="+dd mm ss or deg" onkeydown="handleBatchEditKey(event, ${idx})" style="width: 110px;">
        </td>
        <td class="text-muted">${trTime}</td>
        <td class="text-muted">${maxAlt}</td>
        <td class="text-muted">X=${airmass}</td>
        <td class="text-muted">${t.darkHours.toFixed(1)} h</td>
        <td class="text-muted">${moonDist}</td>
        <td><span class="badge" style="background: rgba(245, 158, 11, 0.2); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.4);">Editing</span></td>
        <td>
          <div class="btn-group" style="gap: 4px;">
            <button class="btn btn-sm btn-accent" onclick="refineCurrentEditWithSimbad(${idx})" title="Fetch coordinates from SIMBAD for this target">🔍 SIMBAD</button>
            <button class="btn btn-sm btn-success" onclick="saveBatchTarget(${idx})" title="Save changes (Enter)">💾 Save</button>
            <button class="btn btn-sm btn-outline" onclick="cancelBatchEdit()" title="Cancel edit (Esc)">✕</button>
          </div>
        </td>
      `;
    } else {
      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td><strong>${escapeHtml(t.name)}</strong></td>
        <td>${escapeHtml(t.raHms)}</td>
        <td>${escapeHtml(t.decDms)}</td>
        <td>${trTime}</td>
        <td>${maxAlt}</td>
        <td>X=${airmass}</td>
        <td>${t.darkHours.toFixed(1)} h</td>
        <td>${moonDist}</td>
        <td><span class="badge ${t.badgeClass}">${t.status}</span></td>
        <td>
          <div class="row-actions-cell">
            <button class="row-icon-btn row-icon-simbad" onclick="event.stopPropagation(); refineBatchTargetSimbad(${idx})" title="Refine position via SIMBAD / Sesame">↗</button>
            <button class="row-icon-btn" onclick="event.stopPropagation(); startBatchEdit(${idx})" title="Edit target Name, RA, Dec">✎</button>
            <button class="row-icon-btn row-icon-danger" onclick="event.stopPropagation(); deleteBatchTarget(${idx})" title="Remove target">×</button>
          </div>
        </td>
      `;
    }

    tbody.appendChild(tr);
  });
}

window.refineCurrentEditWithSimbad = async function(idx) {
  const nameEl = document.getElementById(`editBatchName_${idx}`);
  const raEl = document.getElementById(`editBatchRa_${idx}`);
  const decEl = document.getElementById(`editBatchDec_${idx}`);
  if (!nameEl || !raEl || !decEl) return;

  const name = nameEl.value.trim();
  if (!name) {
    alert("Please enter a target name to search SIMBAD.");
    return;
  }

  const btn = event?.currentTarget;
  const oldText = btn ? btn.textContent : "";
  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳...";
  }

  try {
    const res = await resolveTargetFromSesame(name);
    if (res.valid) {
      raEl.value = res.raHms;
      decEl.value = res.decDms;
      raEl.classList.remove("is-invalid");
      decEl.classList.remove("is-invalid");
      raEl.style.borderColor = "#10b981";
      decEl.style.borderColor = "#10b981";
      setTimeout(() => {
        raEl.style.borderColor = "";
        decEl.style.borderColor = "";
      }, 1500);
    } else {
      alert(`Could not resolve "${name}" in SIMBAD / Sesame.`);
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  }
};

window.refineBatchTargetSimbad = async function(idx) {
  const t = state.batchTargets[idx];
  if (!t) return;

  const row = document.querySelectorAll("#batchTableBody tr")[idx];
  const btn = row ? row.querySelector(".btn-simbad-refine") : null;
  const oldText = btn ? btn.textContent : "";
  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳...";
  }

  try {
    const res = await resolveTargetFromSesame(t.name);
    if (res.valid) {
      const oldRa = t.raHms;
      const oldDec = t.decDms;
      t.ra = res.raDeg;
      t.dec = res.decDeg;
      t.raHms = res.raHms;
      t.decDms = res.decDms;
      t.simbadRefined = true;

      if (state.target.name === t.name) {
        state.target.ra = t.ra;
        state.target.dec = t.dec;
        state.target.raHms = t.raHms;
        state.target.decDms = t.decDms;
        document.getElementById("targetRaInput").value = t.raHms;
        document.getElementById("targetDecInput").value = t.decDms;
        document.getElementById("targetRaInput").dispatchEvent(new Event("input"));
      }

      recomputeBatchMetrics();
      renderBatchTable();
      updateCharts();
      saveBatchTargetsToStorage();
      alert(`SIMBAD refined "${t.name}":\nRA: ${oldRa} -> ${t.raHms}\nDec: ${oldDec} -> ${t.decDms}`);
    } else {
      alert(`Could not resolve "${t.name}" on SIMBAD / Sesame.`);
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  }
};

window.refineAllBatchSimbad = async function() {
  if (state.batchTargets.length === 0) {
    alert("Batch target list is empty.");
    return;
  }

  const btn = document.getElementById("btnBatchRefineSimbad");
  const oldText = btn ? btn.textContent : "";
  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳ Refining Batch...";
  }

  let refinedCount = 0;
  let notFound = [];

  for (let i = 0; i < state.batchTargets.length; i++) {
    const t = state.batchTargets[i];
    if (btn) btn.textContent = `⏳ ${i + 1}/${state.batchTargets.length}...`;
    try {
      const res = await resolveTargetFromSesame(t.name);
      if (res.valid) {
        t.ra = res.raDeg;
        t.dec = res.decDeg;
        t.raHms = res.raHms;
        t.decDms = res.decDms;
        t.simbadRefined = true;
        refinedCount++;
      } else {
        notFound.push(t.name);
      }
    } catch (e) {
      notFound.push(t.name);
    }
  }

  if (btn) {
    btn.disabled = false;
    btn.textContent = oldText;
  }

  recomputeBatchMetrics();
  renderBatchTable();
  updateCharts();
  saveBatchTargetsToStorage();

  if (state.catalogs && state.catalogs.batch && state.catalogs.batch.active) {
    reloadCatalogs();
    drawFallbackFov();
  }

  let msg = `Batch SIMBAD Refinement Complete!\nSuccessfully refined: ${refinedCount} of ${state.batchTargets.length} targets.`;
  if (notFound.length > 0) {
    msg += `\nUnresolved / Kept as-is: ${notFound.slice(0, 8).join(", ")}${notFound.length > 8 ? "..." : ""}`;
  }
  alert(msg);
};

window.startBatchEdit = function(idx) {
  editingBatchIdx = idx;
  renderBatchTable();
  setTimeout(() => {
    const el = document.getElementById(`editBatchName_${idx}`);
    if (el) {
      el.focus();
      el.select();
    }
  }, 50);
};

window.cancelBatchEdit = function() {
  editingBatchIdx = null;
  renderBatchTable();
};

window.handleBatchEditKey = function(event, idx) {
  if (event.key === "Enter") {
    event.preventDefault();
    saveBatchTarget(idx);
  } else if (event.key === "Escape") {
    event.preventDefault();
    cancelBatchEdit();
  }
};

window.saveBatchTarget = function(idx) {
  const nameEl = document.getElementById(`editBatchName_${idx}`);
  const raEl = document.getElementById(`editBatchRa_${idx}`);
  const decEl = document.getElementById(`editBatchDec_${idx}`);
  if (!nameEl || !raEl || !decEl) return;

  const newName = nameEl.value.trim();
  const newRaStr = raEl.value.trim();
  const newDecStr = decEl.value.trim();

  nameEl.classList.remove("is-invalid");
  raEl.classList.remove("is-invalid");
  decEl.classList.remove("is-invalid");

  if (!newName) {
    nameEl.classList.add("is-invalid");
    nameEl.focus();
    alert("Target name cannot be empty.");
    return;
  }

  const raRes = parseRA(newRaStr);
  if (!raRes.valid) {
    raEl.classList.add("is-invalid");
    raEl.focus();
    alert("Invalid RA: " + raRes.error + "\nSupported formats: hh mm ss.s, hh:mm:ss, or decimal degrees.");
    return;
  }

  const decRes = parseDec(newDecStr);
  if (!decRes.valid) {
    decEl.classList.add("is-invalid");
    decEl.focus();
    alert("Invalid Dec: " + decRes.error + "\nSupported formats: +dd mm ss, -dd:mm:ss, or decimal degrees.");
    return;
  }

  const t = state.batchTargets[idx];
  const oldName = t.name;

  t.name = newName;
  t.ra = raRes.deg;
  t.dec = decRes.deg;
  t.raHms = degToHms(raRes.deg, ":");
  t.decDms = degToDms(decRes.deg, ":");

  // If this target was currently active in the main telescope single-target view, sync it
  if (state.target.name === oldName) {
    state.target.name = t.name;
    state.target.ra = t.ra;
    state.target.dec = t.dec;
    state.target.raHms = t.raHms;
    state.target.decDms = t.decDms;

    document.getElementById("targetNameInput").value = t.name;
    document.getElementById("targetRaInput").value = t.raHms;
    document.getElementById("targetDecInput").value = t.decDms;
    document.getElementById("targetRaInput").dispatchEvent(new Event("input"));
  }

  editingBatchIdx = null;
  recomputeBatchMetrics();
  renderBatchTable();
  updateCharts();
  saveBatchTargetsToStorage();
  if (state.catalogs && state.catalogs.batch && state.catalogs.batch.active) {
    reloadCatalogs();
    drawFallbackFov();
  }
};

window.deleteBatchTarget = function(idx) {
  const t = state.batchTargets[idx];
  if (!t) return;
  if (confirm(`Remove "${t.name}" from batch list?`)) {
    state.batchTargets.splice(idx, 1);
    if (editingBatchIdx === idx) {
      editingBatchIdx = null;
    } else if (editingBatchIdx > idx) {
      editingBatchIdx--;
    }
    recomputeBatchMetrics();
    renderBatchTable();
    updateCharts();
    saveBatchTargetsToStorage();
    if (state.catalogs && state.catalogs.batch && state.catalogs.batch.active) {
      reloadCatalogs();
      drawFallbackFov();
    }
  }
};

window.addNewBatchTarget = function() {
  const newNum = state.batchTargets.length + 1;
  state.batchTargets.push({
    name: `Target_${newNum}`,
    ra: 83.633,
    dec: 22.0145,
    raHms: "05:34:31.9",
    decDms: "+22:00:52",
    transit: null,
    darkHours: 0,
    status: "Pending",
    badgeClass: "badge-marginal"
  });
  editingBatchIdx = state.batchTargets.length - 1;
  recomputeBatchMetrics();
  renderBatchTable();
  saveBatchTargetsToStorage();
  setTimeout(() => {
    const el = document.getElementById(`editBatchName_${editingBatchIdx}`);
    if (el) {
      el.focus();
      el.select();
    }
  }, 50);
};

window.focusBatchTarget = function(idx) {
  const t = state.batchTargets[idx];
  if (!t) return;

  state.target = {
    name: t.name,
    ra: t.ra,
    dec: t.dec,
    raHms: t.raHms,
    decDms: t.decDms
  };

  document.getElementById("targetNameInput").value = t.name;
  document.getElementById("targetRaInput").value = t.raHms;
  document.getElementById("targetDecInput").value = t.decDms;
  document.getElementById("targetRaInput").dispatchEvent(new Event("input"));
};

function executeBatchImport() {
  const text = document.getElementById("batchImportTextarea").value.trim();
  if (!text) return;

  const lines = text.split("\n");
  const newTargets = [];

  lines.forEach(line => {
    line = line.trim();
    if (!line || line.startsWith("#") || line.toLowerCase().startsWith("name")) return;

    // Split by comma or tab or multi-space
    let tokens = line.split(",").map(t => t.trim());
    if (tokens.length < 3) {
      tokens = line.split("\t").map(t => t.trim());
    }
    if (tokens.length >= 3) {
      const name = tokens[0];
      const raRes = parseRA(tokens[1]);
      const decRes = parseDec(tokens[2]);
      if (raRes.valid && decRes.valid) {
        newTargets.push({
          name: name,
          ra: raRes.deg,
          dec: decRes.deg,
          raHms: degToHms(raRes.deg, ":"),
          decDms: degToDms(decRes.deg, ":")
        });
      }
    }
  });

  if (newTargets.length > 0) {
    state.batchTargets = newTargets;
    recomputeBatchMetrics();
    renderBatchTable();
    updateCharts();
    saveBatchTargetsToStorage();
    document.getElementById("importModal").classList.remove("active");
  } else {
    alert("Could not parse target lines. Format: Name, RA, Dec (e.g. M31, 00 42 44.3, +41 16 08)");
  }
}

function exportBatchCsv() {
  if (state.batchTargets.length === 0) {
    alert("No batch targets to export");
    return;
  }

  let csv = "Name,RA_HMS,Dec_DMS,RA_Deg,Dec_Deg,Transit_IST,Max_Alt_Deg,Transit_Airmass,Dark_Hours_Observable,Moon_Sep_Deg,Status\n";
  state.batchTargets.forEach(t => {
    const trTime = t.transit ? `${Math.floor(t.transit.timeHours)}:${String(Math.floor((t.transit.timeHours % 1) * 60)).padStart(2, "0")}` : "";
    csv += `"${t.name}","${t.raHms}","${t.decDms}",${t.ra.toFixed(5)},${t.dec.toFixed(5)},"${trTime}",${t.transit ? t.transit.alt.toFixed(2) : ""},${t.transit ? t.transit.airmass.toFixed(2) : ""},${t.darkHours.toFixed(2)},${t.transit ? t.transit.moonSep.toFixed(1) : ""},"${t.status}"\n`;
  });

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `DOT_Devasthal_Visibility_${state.dateStr}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Live DOT + DFOT Weather & All-Sky Camera (same-origin or Tailscale Funnel CORS proxy + Open-Meteo fallback)
 */
const WX_API_BASE = (() => {
  const host = (window.location.hostname || "").toLowerCase();
  if (host === "127.0.0.1" || host === "localhost" || host === "void-pc.tail511a34.ts.net") {
    return "";
  }
  return "https://void-pc.tail511a34.ts.net";
})();

function initLiveWeather() {
  const navPill = document.getElementById("navWeatherPill");
  const weatherCard = document.getElementById("weatherCard");
  if (navPill && weatherCard) {
    navPill.addEventListener("click", () => {
      if (weatherCard.classList.contains("is-collapsed")) {
        weatherCard.classList.remove("is-collapsed");
        const btn = weatherCard.querySelector(".card-collapse-btn");
        if (btn) btn.textContent = "–";
      }
      weatherCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }

  const lightbox = document.getElementById("allskyLightbox");
  const fullImg = document.getElementById("wxAllskyFull");
  const openBtn = document.getElementById("btnOpenAllsky");
  const closeBtn = document.getElementById("btnCloseAllsky");
  const backdrop = document.getElementById("allskyBackdrop");
  let activeCam = "dot";

  const updateAllskySrc = () => {
    const label = activeCam === "dfot" ? "1.3m DFOT All-Sky Camera" : "3.6m DOT All-Sky Camera";
    const tEl = document.getElementById("wxAllskyTitle");
    const mEl = document.getElementById("wxLightboxTitle");
    if (tEl) tEl.textContent = label;
    if (mEl) mEl.textContent = `${label} (Devasthal)`;
    const url = `${WX_API_BASE}/api/allsky?station=${activeCam}&t=${Date.now()}`;
    const thumb = document.getElementById("wxAllskyThumb");
    if (thumb) {
      thumb.style.display = "";
      thumb.onerror = () => {
        thumb.style.display = "none";
        if (tEl) tEl.textContent = `${label} (Offline / Daytime)`;
      };
      thumb.onload = () => {
        thumb.style.display = "";
      };
      thumb.src = url;
    }
    if (fullImg && lightbox && !lightbox.hidden) fullImg.src = url;
    document.querySelectorAll(".wx-cam-btn").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-cam") === activeCam);
    });
  };

  document.querySelectorAll(".wx-cam-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.getAttribute("data-cam") === "dfot" ? "dfot" : "dot";
      if (next !== activeCam) {
        activeCam = next;
        updateAllskySrc();
      }
    });
  });

  const closeLightbox = () => { if (lightbox) lightbox.hidden = true; };
  if (openBtn && lightbox && fullImg) {
    openBtn.addEventListener("click", () => {
      fullImg.src = `${WX_API_BASE}/api/allsky?station=${activeCam}&t=${Date.now()}`;
      lightbox.hidden = false;
    });
  }
  if (closeBtn) closeBtn.addEventListener("click", closeLightbox);
  if (backdrop) backdrop.addEventListener("click", closeLightbox);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && lightbox && !lightbox.hidden) closeLightbox();
  });

  const statusMeta = (st, obs) => {
    if (st === "offline") return { cls: "wx-unknown", label: "OFFLINE" };
    if (obs === "no_obs") return { cls: "wx-no_obs", label: st === "stale" ? "NO OBS (STALE)" : "NO OBS" };
    if (obs === "warning") return { cls: "wx-warning", label: st === "stale" ? "WARN (STALE)" : "WARNING" };
    if (obs === "safe") return { cls: "wx-safe", label: st === "stale" ? "SAFE (STALE)" : "SAFE" };
    return { cls: "wx-unknown", label: "--" };
  };
  const fmt = (v, unit = "", digits = 1) => (v !== null && v !== undefined && Number.isFinite(v)) ? `${Number(v).toFixed(digits)}${unit}` : "—";
  const windArrow = (deg) => (deg !== null && deg !== undefined && Number.isFinite(deg))
    ? `<span style="display:inline-block;transform:rotate(${Math.round(deg)}deg);margin-right:3px;">↓</span>`
    : "";

  async function fetchOpenMeteoFallback() {
    const omUrl =
      "https://api.open-meteo.com/v1/forecast?latitude=29.3609&longitude=79.6843"
      + "&current=temperature_2m,relative_humidity_2m,dew_point_2m,wind_speed_10m,wind_direction_10m,surface_pressure,rain"
      + "&wind_speed_unit=ms&timezone=UTC";
    const r = await fetch(omUrl, { cache: "no-store" });
    if (!r.ok) throw new Error(`Open-Meteo HTTP ${r.status}`);
    const j = await r.json();
    const cur = j.current || {};
    const temp = cur.temperature_2m ?? null;
    const rh = cur.relative_humidity_2m ?? null;
    const dew = cur.dew_point_2m ?? null;
    const ws = cur.wind_speed_10m ?? null;
    const wd = cur.wind_direction_10m ?? null;
    const pres = cur.surface_pressure ?? null;
    const rain = cur.rain ?? 0;
    const spread = (temp !== null && dew !== null) ? (temp - dew) : null;
    const obsStatus = (rain > 0 || (rh !== null && rh > 85) || (ws !== null && ws > 15))
      ? "no_obs"
      : ((rh !== null && rh > 75) || (ws !== null && ws > 10)) ? "warning" : "safe";
    return {
      updated_at_utc: cur.time ? `${cur.time}Z` : new Date().toISOString(),
      source: "open-meteo",
      allsky_available: { dot: false, dfot: false },
      dot: {
        status: "live",
        observing_status: obsStatus,
        air_temp: temp,
        dew_point_temp: dew,
        humidity: rh,
        dew_spread_c: spread,
        wind_speed: ws,
        wind_direction: wd,
        wind_cardinal: "(Open-Meteo)"
      },
      dfot: {
        status: "live",
        observing_status: obsStatus,
        outside_temp: temp,
        dewpoint: dew,
        humidity: rh,
        dew_spread_c: spread,
        wind_speed: ws,
        wind_dir: wd,
        wind_cardinal: "(Open-Meteo)",
        barometer: pres,
        barometer_trend_3h: null,
        rain_rate: rain
      }
    };
  }

  async function refreshWeather() {
    try {
      let data = null;
      try {
        const resp = await fetch(`${WX_API_BASE}/api/weather`, { cache: "no-store" });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        data = await resp.json();
      } catch (_) {
        data = await fetchOpenMeteoFallback();
      }
      const dot = data.dot || {};
      const dfot = data.dfot || {};

      const dotM = statusMeta(dot.status, dot.observing_status);
      const dfotM = statusMeta(dfot.status, dfot.observing_status);

      const navDotDot = document.getElementById("navDotDot");
      const navDotVal = document.getElementById("navDotVal");
      const navDfotDot = document.getElementById("navDfotDot");
      const navDfotVal = document.getElementById("navDfotVal");
      if (navDotDot) navDotDot.className = `wx-dot ${dotM.cls}`;
      if (navDotVal) navDotVal.textContent = dot.status === "offline" ? "offline" : `${fmt(dot.humidity, "%", 0)} ${fmt(dot.wind_speed, "m/s", 1)}`;
      if (navDfotDot) navDfotDot.className = `wx-dot ${dfotM.cls}`;
      if (navDfotVal) navDfotVal.textContent = dfot.status === "offline" ? "offline" : `${fmt(dfot.humidity, "%", 0)} ${fmt(dfot.wind_speed, "m/s", 1)}`;

      const sumEl = document.getElementById("weatherSummary");
      if (sumEl) sumEl.textContent = `DOT ${fmt(dot.humidity, "%", 0)} · DFOT ${fmt(dfot.humidity, "%", 0)}`;

      const dotBadge = document.getElementById("wxDotBadge");
      if (dotBadge) { dotBadge.className = `wx-status-pill ${dotM.cls}`; dotBadge.textContent = dotM.label; }
      const dotMetrics = document.getElementById("wxDotMetrics");
      if (dotMetrics) {
        dotMetrics.innerHTML = dot.status === "offline"
          ? `<span class="wx-meta-muted">Station offline</span>`
          : `<div><span class="wx-m-lbl">Temp / Dew</span>${fmt(dot.air_temp, "°C")} / ${fmt(dot.dew_point_temp, "°C")}</div>`
          + `<div><span class="wx-m-lbl">Humidity / ΔT</span>${fmt(dot.humidity, "%", 0)} / ${fmt(dot.dew_spread_c, "°C")}</div>`
          + `<div><span class="wx-m-lbl">Wind</span>${windArrow(dot.wind_direction)}${fmt(dot.wind_speed, " m/s")} ${dot.wind_cardinal || ""}</div>`
          + `<div><span class="wx-m-lbl">Status</span>${dotM.label}</div>`;
      }

      const dfotBadge = document.getElementById("wxDfotBadge");
      if (dfotBadge) { dfotBadge.className = `wx-status-pill ${dfotM.cls}`; dfotBadge.textContent = dfotM.label; }
      const dfotMetrics = document.getElementById("wxDfotMetrics");
      if (dfotMetrics) {
        const trendStr = (dfot.barometer_trend_3h !== null && dfot.barometer_trend_3h !== undefined)
          ? ` (${dfot.barometer_trend_3h >= 0 ? "+" : ""}${dfot.barometer_trend_3h.toFixed(1)})`
          : "";
        dfotMetrics.innerHTML = dfot.status === "offline"
          ? `<span class="wx-meta-muted">Station offline</span>`
          : `<div><span class="wx-m-lbl">Temp / Dew</span>${fmt(dfot.outside_temp, "°C")} / ${fmt(dfot.dewpoint, "°C")}</div>`
          + `<div><span class="wx-m-lbl">Humidity / ΔT</span>${fmt(dfot.humidity, "%", 0)} / ${fmt(dfot.dew_spread_c, "°C")}</div>`
          + `<div><span class="wx-m-lbl">Wind</span>${windArrow(dfot.wind_dir)}${fmt(dfot.wind_speed, " m/s")} ${dfot.wind_cardinal || ""}</div>`
          + `<div><span class="wx-m-lbl">Baro / Rain</span>${fmt(dfot.barometer, " mb", 0)}${trendStr} · ${dfot.rain_rate === null ? "0" : fmt(dfot.rain_rate, "")}</div>`;
      }

      const updEl = document.getElementById("wxUpdatedAt");
      if (updEl && data.updated_at_utc) updEl.textContent = `${data.updated_at_utc.slice(11, 16)} UTC`;

      const avail = data.allsky_available || { dot: true, dfot: false };
      const bothCams = Boolean(avail.dot && avail.dfot);
      const tSide = document.getElementById("wxCamToggleSidebar");
      const tMod = document.getElementById("wxCamToggleModal");
      if (tSide) tSide.hidden = !bothCams;
      if (tMod) tMod.hidden = !bothCams;
      if (!avail.dfot && activeCam === "dfot") activeCam = "dot";
      else if (!avail.dot && avail.dfot && activeCam === "dot") activeCam = "dfot";

      updateAllskySrc();
    } catch (_) {
      const sumEl = document.getElementById("weatherSummary");
      if (sumEl) sumEl.textContent = "Weather offline";
      const dotMetrics = document.getElementById("wxDotMetrics");
      if (dotMetrics) dotMetrics.innerHTML = `<span class="wx-meta-muted">Weather proxy unreachable</span>`;
      const dfotMetrics = document.getElementById("wxDfotMetrics");
      if (dfotMetrics) dfotMetrics.innerHTML = `<span class="wx-meta-muted">Weather proxy unreachable</span>`;
    }
  }

  refreshWeather();
  setInterval(refreshWeather, 30000);
}


// ============================================================================
// Universal Floating Scrubber Dock & Crisp DPR ResizeObservers
// ============================================================================
(function initCockpitEnhancements() {
  const init = () => {
    // 1. Floating Scrubber Dock collapse/expand toggle
    const dock = document.getElementById("floatingScrubberDock");
    const toggleBtn = document.getElementById("btnToggleScrubberDock");
    if (dock && toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        const min = dock.classList.toggle("is-minimized");
        toggleBtn.textContent = min ? "⏱" : "▾";
        toggleBtn.title = min ? "Expand Time Scrubber" : "Minimize Time Scrubber";
      });
    }

    if (typeof ResizeObserver === "undefined") return;

    // 2. Sky Radar Dome ResizeObserver (sharp DPR sizing in normal & maximized views)
    const radarBox = document.querySelector("#radarCard .radar-box");
    const radarCanvas = document.getElementById("skyRadarCanvas");
    if (radarBox && radarCanvas) {
      const radarRO = new ResizeObserver(() => {
        const rect = radarBox.getBoundingClientRect();
        const size = Math.max(180, Math.floor(Math.min(rect.width - 12, rect.height - 12)));
        radarCanvas.style.width = `${size}px`;
        radarCanvas.style.height = `${size}px`;
        drawSkyRadar();
      });
      radarRO.observe(radarBox);
    }

    // 3. Elevation & Moon Canvas ResizeObserver (prevents horizontal skew on mobile)
    const syncChartCanvas = (boxSelector, canvasId, getChart) => {
      const box = document.querySelector(boxSelector);
      const canvas = document.getElementById(canvasId);
      if (!box || !canvas) return;
      const ro = new ResizeObserver(() => {
        const chart = getChart();
        if (!chart) return;
        const isVeryNarrow = canvas.clientWidth < 400;
        if (chart.options && chart.options.scales) {
          if (chart.options.scales.y && chart.options.scales.y.title) {
            chart.options.scales.y.title.display = !isVeryNarrow;
          }
          if (chart.options.scales.yAirmass && chart.options.scales.yAirmass.title) {
            chart.options.scales.yAirmass.title.display = !isVeryNarrow;
          }
        }
        const dpr = window.devicePixelRatio || 1;
        const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
        const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        chart.resize();
        if (canvasId === "elevationChartCanvas" && moonChart) {
          moonChart.update("none");
        }
      });
      ro.observe(box);
    };

    syncChartCanvas(".chart-container-box", "elevationChartCanvas", () => elevationChart);
    syncChartCanvas(".subchart-container-box", "moonChartCanvas", () => moonChart);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
