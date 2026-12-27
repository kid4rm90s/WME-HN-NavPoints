// ==UserScript==
// @name            WME HN NavPoints
// @namespace       https://greasyfork.org/users/166843
// @description     Shows navigation points of all house numbers in WME
// @version         2026.12.27.02
// @author          dBsooner / JS55CT
// @grant           GM_info
// @grant           GM_xmlhttpRequest
// @connect         greasyfork.org
// @require         https://update.greasyfork.org/scripts/509664/WME%20Utils%20-%20Bootstrap.js
// @require         https://greasyfork.org/scripts/24851-wazewrap/code/WazeWrap.js
// @license         GPLv3
// @match         *://*.waze.com/*editor*
// @exclude       *://*.waze.com/user/editor*
// @exclude       *://*.waze.com/editor/sdk/*
// @contributionURL https://github.com/WazeDev/Thank-The-Authors
// ==/UserScript==

/*
 * Original concept and code for WME HN NavPoints was written by MajkiiTelini. After version 0.6.6, this
 * script is maintained by the WazeDev team. Special thanks is definitely given to MajkiiTelini for his
 * hard work and dedication to the original script.
 *
 * SDK Migration (2026): Migrated from legacy W object and OpenLayers to WME SDK by JS55CT
 */

/* global bootstrap, turf, WazeWrap, GM_info */

(async function () {
  'use strict';

  // **************************************************************************************************************
  // IMPORTANT: Update this when releasing a new version of script
  // **************************************************************************************************************
  const SHOW_UPDATE_MESSAGE = true;
  const SCRIPT_VERSION_CHANGES = [
    'Added RPP (Residential Place Point) NavPoints support with dedicated RPP NavPoints Lines and RPP NavPoints Numbers layers, live venue edit tracking, and customizable keyboard shortcuts.',
    'Updated both HN and RPP markers to auto-sized rectangular boxes so longer house numbers and labels fit cleanly inside.',
    'Added cyan RPP NavPoint entry to the sidebar Color Legend (RPPs display while WME\'s native Residential Places layer is enabled).',
  ];

  // =====================================================================
  // CONSTANTS & METADATA
  // =====================================================================

  const _SCRIPT_LONG_NAME = GM_info.script.name;
  const _IS_ALPHA_VERSION = /\(DEV\)/i.test(_SCRIPT_LONG_NAME);
  const _IS_BETA_VERSION = /beta/i.test(_SCRIPT_LONG_NAME);
  const _DEBUG = _IS_ALPHA_VERSION || _IS_BETA_VERSION || /dev/i.test(_SCRIPT_LONG_NAME);
  const _SCRIPT_SHORT_NAME = `HN NavPoints${_IS_ALPHA_VERSION ? ' Ω' : _IS_BETA_VERSION ? ' β' : ''}`;
  const SCRIPT_VERSION = GM_info.script.version.toString();
  const _PROD_DL_URL = 'https://greasyfork.org/scripts/390565-wme-hn-navpoints/code/WME%20HN%20NavPoints.user.js';
  const _BETA_DL_URL =
    'YUhSMGNITTZMeTluY21WaGMzbG1iM0pyTG05eVp5OXpZM0pwY0hSekx6TTVNRFUzTXkxM2JXVXRhRzR0Ym1GMmNHOXBiblJ6TFdKbGRHRXZZMjlrWlM5WFRVVWxNakJJVGlVeU1FNWhkbEJ2YVc1MGN5VXlNQ2hpWlhSaEtTNTFjMlZ5TG1weg==';

  const dec = (s = '') => atob(atob(s));

  const DOWNLOAD_URL = _IS_BETA_VERSION ? dec(_BETA_DL_URL) : _PROD_DL_URL;
  const FORUM_URL = 'https://www.waze.com/discuss/t/script-wme-hn-navpoints/182066/210';
  const SETTINGS_STORE_NAME = 'WMEHNNavPoints';
  const _LOAD_BEGIN_TIME = performance.now();

  // Layer names (internal map layer identifiers)
  const LAYER_HN_LINES = 'HNNavPointsLinesLayer';
  const LAYER_HN_MARKERS = 'HNNavPointsMarkersLayer';
  const LAYER_RPP_LINES = 'RPPNavPointsLinesLayer';
  const LAYER_RPP_MARKERS = 'RPPNavPointsMarkersLayer';

  // Layer checkbox names (displayed in WME sidebar)
  const CHECKBOX_NAME_HN_LINES = 'HN NavPoints Lines';
  const CHECKBOX_NAME_HN_MARKERS = 'HN NavPoints Numbers';
  const CHECKBOX_NAME_RPP_LINES = 'RPP NavPoints Lines';
  const CHECKBOX_NAME_RPP_MARKERS = 'RPP NavPoints Numbers';

  // RPP visual styling constants
  const RPP_COLOR = '#00E5FF';
  const RPP_SECONDARY_COLOR = '#00B0FF';

  // =====================================================================
  // LOGGING UTILITIES
  // =====================================================================

  /** Log a message to the console with script prefix. */
  function log(msg, data = '') {
    console.log(`${_SCRIPT_SHORT_NAME}:`, msg, data);
  }

  /** Log an error message to the console with script prefix. */
  function logError(msg, err = '') {
    console.error(`${_SCRIPT_SHORT_NAME}:`, new Error(msg), err);
  }

  /** Log a debug message (only if _DEBUG is true). */
  function logDebug(msg, data = '') {
    if (_DEBUG) log(msg, data);
  }

  /** Wrap an async listener so a rejection is logged instead of escaping as an unhandled promise error. */
  function safe(fn) {
    return (...args) => Promise.resolve(fn(...args)).catch((err) => logError('Handler failed:', err));
  }

  // =====================================================================
  // UTILITY FUNCTIONS
  // =====================================================================

  // =====================================================================
  // SHORTCUT HELPER FUNCTIONS (from WMEPIE, verified 2026-03-11)
  // =====================================================================
  /* prettier-ignore */
  const _KEYCODE_TO_CHAR = { 65: 'A', 66: 'B', 67: 'C', 68: 'D', 69: 'E', 70: 'F', 71: 'G', 72: 'H', 73: 'I', 74: 'J', 75: 'K', 76: 'L', 77: 'M',
    78: 'N', 79: 'O', 80: 'P', 81: 'Q', 82: 'R', 83: 'S', 84: 'T', 85: 'U', 86: 'V', 87: 'W', 88: 'X', 89: 'Y', 90: 'Z', 48: '0', 49: '1',
    50: '2', 51: '3', 52: '4', 53: '5', 54: '6', 55: '7', 56: '8', 57: '9', 112: 'F1', 113: 'F2', 114: 'F3', 115: 'F4', 116: 'F5', 117: 'F6',
    118: 'F7', 119: 'F8', 120: 'F9', 121: 'F10', 122: 'F11', 123: 'F12', 32: 'Space', 13: 'Enter', 9: 'Tab', 27: 'Esc', 8: 'Backspace',
    46: 'Delete', 36: 'Home', 35: 'End', 33: 'PageUp', 34: 'PageDown', 45: 'Insert', 37: '←', 38: '↑', 39: '→', 40: '↓', 188: ',', 190: '.',
    191: '/', 186: ';', 222: "'", 219: '[', 221: ']', 220: '\\', 189: '-', 187: '=', 192: '`' };

  const _CHAR_TO_KEYCODE = Object.fromEntries(Object.entries(_KEYCODE_TO_CHAR).map(([k, v]) => [v.toUpperCase(), Number(k)]));
  const _MOD_CHAR_TO_VAL = { C: 1, S: 2, A: 4 };

  /** Convert shortcut combo format (e.g., 'S+N') to raw keycode format (e.g., '2,78'). */
  function _comboToRaw(str) {
    if (!str || str === '' || str === '-1' || str === 'None') return null;
    if (/^\d+,-?\d+$/.test(str)) {
      const kc = parseInt(str.split(',')[1], 10);
      return kc < 0 ? null : str;
    }
    const s = String(str).toUpperCase();
    if (/^[A-Z0-9]$/.test(s)) return `0,${s.charCodeAt(0)}`;
    if (_CHAR_TO_KEYCODE[s] !== undefined) return `0,${_CHAR_TO_KEYCODE[s]}`;
    const mLetter = s.match(/^([ACS]+)\+([A-Z0-9])$/);
    if (mLetter) {
      const mod = mLetter[1].split('').reduce((a, c) => a | (_MOD_CHAR_TO_VAL[c] || 0), 0);
      return `${mod},${mLetter[2].charCodeAt(0)}`;
    }
    const mNumeric = s.match(/^([ACS]+)\+(\d+)$/);
    if (mNumeric) {
      const mod = mNumeric[1].split('').reduce((a, c) => a | (_MOD_CHAR_TO_VAL[c] || 0), 0);
      return `${mod},${mNumeric[2]}`;
    }
    const mSpecial = s.match(/^([ACS]+)\+(.+)$/);
    if (mSpecial && _CHAR_TO_KEYCODE[mSpecial[2]] !== undefined) {
      const mod = mSpecial[1].split('').reduce((a, c) => a | (_MOD_CHAR_TO_VAL[c] || 0), 0);
      return `${mod},${_CHAR_TO_KEYCODE[mSpecial[2]]}`;
    }
    return null;
  }

  /** Convert shortcut raw keycode format (e.g., '2,78') to combo format (e.g., 'S+N'). */
  function _rawToCombo(str) {
    const raw = _comboToRaw(str);
    if (!raw) return null;
    const [modStr, keyStr] = raw.split(',');
    const mod = parseInt(modStr, 10);
    const keyCode = parseInt(keyStr, 10);
    const keyChar = _KEYCODE_TO_CHAR[keyCode] || String(keyCode);
    let mods = '';
    if (mod & 1) mods += 'C';
    if (mod & 2) mods += 'S';
    if (mod & 4) mods += 'A';
    return mods ? `${mods}+${keyChar}` : keyChar;
  }

  /** Normalize a shortcut value to {raw, combo} object format. */
  function _normalizeShortcut(val) {
    const src = val && typeof val === 'object' ? (val.raw ?? val.combo) : val;
    const raw = _comboToRaw(src);
    const combo = _rawToCombo(raw);
    return { raw, combo };
  }

  // =====================================================================
  // GLOBAL STATE
  // =====================================================================

  let sdk; // WME SDK instance
  let settings = {};

  // =====================================================================
  // SEGMENT CACHING STATE (Phase 1: Smart viewport caching)
  // =====================================================================

  const renderedSegmentIds = new Set(); // Track which segments are currently rendered on the map
  const cachedHNsBySegment = new Map(); // Cache HN data: segmentId -> HN[] (persisted between pan events)
  const modifiedHNIds = new Set(); // Track HN IDs being edited (format: "segmentID/hnNumber")
  const modifiedHNOps = new Map(); // Track operation type for each HN: "moved", "updated", "deleted", "added"
  const cachedRPPsById = new Map(); // Cache RPP data: venueId -> { venue, houseNumber }

  // =====================================================================
  // SETTINGS MANAGEMENT
  // =====================================================================

  /** Load settings from localStorage and apply defaults. */
  async function loadSettings() {
    const defaults = {
      disableBelowZoom: 17,
      enableTooltip: false, // Simplified: no tooltips with SDK
      hnLines: true,
      hnNumbers: true,
      rppLines: true,
      rppNumbers: true,
      markerPointRadius: 14,
      markerFontSize: 11,
      markerFillOpacity: 1.0,
      zIndexPosition: 'above',
      toggleHNNavPointsShortcut: null,
      toggleHNNavPointsNumbersShortcut: null,
      toggleRPPNavPointsShortcut: null,
      toggleRPPNavPointsNumbersShortcut: null,
      lastSaved: 0,
      lastVersion: undefined,
    };
    const saved = JSON.parse(localStorage.getItem(SETTINGS_STORE_NAME) || '{}');
    Object.assign(settings, defaults, saved);

    // Normalize shortcuts
    settings.toggleHNNavPointsShortcut = _normalizeShortcut(settings.toggleHNNavPointsShortcut);
    settings.toggleHNNavPointsNumbersShortcut = _normalizeShortcut(settings.toggleHNNavPointsNumbersShortcut);
    settings.toggleRPPNavPointsShortcut = _normalizeShortcut(settings.toggleRPPNavPointsShortcut);
    settings.toggleRPPNavPointsNumbersShortcut = _normalizeShortcut(settings.toggleRPPNavPointsNumbersShortcut);
  }

  /** Read user-modified shortcut keys from the SDK into settings (no storage write). */
  async function captureShortcutKeys() {
    const allShortcuts = (await sdk.Shortcuts.getAllShortcuts()) || [];
    allShortcuts.forEach((sc) => {
      if (sc.shortcutId === 'ToggleHNNavPointsShortcut') {
        settings.toggleHNNavPointsShortcut = _normalizeShortcut(sc.shortcutKeys);
      } else if (sc.shortcutId === 'ToggleHNNumbersShortcut') {
        settings.toggleHNNavPointsNumbersShortcut = _normalizeShortcut(sc.shortcutKeys);
      } else if (sc.shortcutId === 'ToggleRPPNavPointsShortcut') {
        settings.toggleRPPNavPointsShortcut = _normalizeShortcut(sc.shortcutKeys);
      } else if (sc.shortcutId === 'ToggleRPPNumbersShortcut') {
        settings.toggleRPPNavPointsNumbersShortcut = _normalizeShortcut(sc.shortcutKeys);
      }
    });
  }

  /** Write settings to localStorage. Sync so it can run from beforeunload; reads no SDK values. */
  function persistSettings() {
    settings.lastVersion = SCRIPT_VERSION;
    settings.lastSaved = Date.now();

    const toSave = {
      disableBelowZoom: settings.disableBelowZoom,
      hnLines: settings.hnLines,
      hnNumbers: settings.hnNumbers,
      rppLines: settings.rppLines,
      rppNumbers: settings.rppNumbers,
      markerPointRadius: settings.markerPointRadius,
      markerFontSize: settings.markerFontSize,
      markerFillOpacity: settings.markerFillOpacity,
      zIndexPosition: settings.zIndexPosition,
      toggleHNNavPointsShortcut: settings.toggleHNNavPointsShortcut.raw,
      toggleHNNavPointsNumbersShortcut: settings.toggleHNNavPointsNumbersShortcut.raw,
      toggleRPPNavPointsShortcut: settings.toggleRPPNavPointsShortcut.raw,
      toggleRPPNavPointsNumbersShortcut: settings.toggleRPPNavPointsNumbersShortcut.raw,
      lastSaved: settings.lastSaved,
      lastVersion: settings.lastVersion,
    };
    localStorage.setItem(SETTINGS_STORE_NAME, JSON.stringify(toSave));
    logDebug('Settings saved');
  }

  /** Capture user-modified shortcut keys from the SDK, then persist settings. */
  async function saveSettings() {
    await captureShortcutKeys();
    persistSettings();
  }

  // =====================================================================
  // LAYER CREATION & MANAGEMENT
  // =====================================================================

  /** Apply Z-index offsets for all HN and RPP layers relative to GIS Layers. Always maintains: lines below markers. */
  async function applyZIndices(gisZIndex) {
    if (settings.zIndexPosition === 'above') {
      await sdk.Map.setLayerZIndex({ layerName: LAYER_HN_LINES, zIndex: gisZIndex + 6 });
      await sdk.Map.setLayerZIndex({ layerName: `${LAYER_HN_LINES}_colored`, zIndex: gisZIndex + 7 });
      await sdk.Map.setLayerZIndex({ layerName: LAYER_RPP_LINES, zIndex: gisZIndex + 8 });
      await sdk.Map.setLayerZIndex({ layerName: `${LAYER_RPP_LINES}_colored`, zIndex: gisZIndex + 9 });
      await sdk.Map.setLayerZIndex({ layerName: LAYER_HN_MARKERS, zIndex: gisZIndex + 10 });
      await sdk.Map.setLayerZIndex({ layerName: LAYER_RPP_MARKERS, zIndex: gisZIndex + 11 });
    } else {
      await sdk.Map.setLayerZIndex({ layerName: LAYER_HN_LINES, zIndex: gisZIndex - 6 });
      await sdk.Map.setLayerZIndex({ layerName: `${LAYER_HN_LINES}_colored`, zIndex: gisZIndex - 5 });
      await sdk.Map.setLayerZIndex({ layerName: LAYER_RPP_LINES, zIndex: gisZIndex - 4 });
      await sdk.Map.setLayerZIndex({ layerName: `${LAYER_RPP_LINES}_colored`, zIndex: gisZIndex - 3 });
      await sdk.Map.setLayerZIndex({ layerName: LAYER_HN_MARKERS, zIndex: gisZIndex - 2 });
      await sdk.Map.setLayerZIndex({ layerName: LAYER_RPP_MARKERS, zIndex: gisZIndex - 1 });
    }
  }

  /** Adjust Z-index of HN and RPP layers relative to GIS Layers. Always maintains: lines below markers. */
  async function setZIndex() {
    if (settings.zIndexPosition === 'disabled') {
      logDebug('Z-index adjustment disabled');
      return;
    }
    logDebug(`Adjusting Z-index: NavPoints ${settings.zIndexPosition} GIS Layers...`);
    try {
      const gisZIndex = await sdk.Map.getLayerZIndex({ layerName: 'GIS Layers - Default' });
      await applyZIndices(gisZIndex);
      logDebug(`✓ Z-index adjusted: HN & RPP layers now ${settings.zIndexPosition} GIS Layers (markers always on top)`);
    } catch (e) {
      if (!(e instanceof sdk.Errors.InvalidStateError)) {
        throw e;
      }
      logDebug('GIS Layers not yet available, watching for it...');
      const observer = new MutationObserver(async () => {
        try {
          const gisZIndex = await sdk.Map.getLayerZIndex({ layerName: 'GIS Layers - Default' });
          await applyZIndices(gisZIndex);
          logDebug(`✓ Z-index adjusted after GIS Layers loaded: ${settings.zIndexPosition} GIS Layers`);
          observer.disconnect();
        } catch (err) {
          if (!(err instanceof sdk.Errors.InvalidStateError)) {
            throw err;
          }
        }
      });
      observer.observe(document.querySelector('#user-tabs'), { subtree: true, childList: true });
    }
  }

  const _labelMeasureCtx = document.createElement('canvas').getContext('2d');

  /** Compute pixel dimensions { width, height } for a rectangular marker that fits its label text. */
  function getMarkerDimensions(label) {
    const text = label ? String(label) : '';
    const fontSize = settings.markerFontSize;
    const minWidth = Math.round(settings.markerPointRadius * 2);
    const height = Math.round(Math.max(settings.markerPointRadius * 1.6, fontSize + 8));

    let textWidth = 0;
    if (text && _labelMeasureCtx) {
      _labelMeasureCtx.font = `bold ${fontSize}px Arial, sans-serif`;
      textWidth = Math.ceil(_labelMeasureCtx.measureText(text).width);
    } else if (text) {
      textWidth = Math.ceil(text.length * fontSize * 0.65);
    }

    const width = Math.max(minWidth, textWidth + 12);
    return { width, height };
  }

  /** Build a crisp SVG data URI rectangle matching exact pixel width/height, corner radius, and fill color. */
  function buildMarkerRectSvgDataUri(width, height, fillColor, rx = 0) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="${rx}" ry="${rx}" fill="${fillColor}" stroke="#000000" stroke-width="2"/></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  /** Create and register SDK map layers for HN lines and markers with styleRules and layer switcher. */
  async function createLayers() {
    logDebug('Creating SDK layers...');

    // Create two layers: one for black outline, one for colored stroke

    await sdk.Map.addLayer({
      layerName: LAYER_HN_LINES,
      zIndexing: true,
      styleRules: [
        {
          predicate: (props, zoomLevel) => zoomLevel >= settings.disableBelowZoom && settings.hnLines && props.type === 'hnLine',
          style: {
            stroke: true,
            fill: false,
            strokeColor: '#000000',
            strokeWidth: 4,
            strokeOpacity: 0.5,
            strokeDashstyle: 'dash',
          },
        },
        {
          style: { visible: false },
        },
      ],
    });

    // Colored stroke layer (on top of black outline)
    await sdk.Map.addLayer({
      layerName: `${LAYER_HN_LINES}_colored`,
      zIndexing: true,
      styleRules: [
        {
          predicate: (props, zoomLevel) => zoomLevel >= settings.disableBelowZoom && settings.hnLines && props.type === 'hnLine',
          style: {
            stroke: true,
            fill: false,
            strokeColor: '${getStrokeColor}',
            strokeWidth: 2,
            strokeOpacity: 1,
            strokeDashstyle: 'dash',
          },
        },
        {
          style: { visible: false },
        },
      ],
      styleContext: {
        getStrokeColor: (context) => context?.feature?.properties?.strokeColor || '#FFFF00',
      },
    });

    await sdk.Map.addLayer({
      layerName: LAYER_HN_MARKERS,
      zIndexing: true,
      styleRules: [
        {
          predicate: (props, zoomLevel) => zoomLevel >= settings.disableBelowZoom && settings.hnNumbers && props.type === 'hnMarker',
          style: {
            externalGraphic: '${getExternalGraphic}',
            graphicWidth: '${getGraphicWidth}',
            graphicHeight: '${getGraphicHeight}',
            graphicOpacity: '${getFillOpacity}',
            label: '${hnNumber}',
            fontColor: '#000000',
            fontSize: '${getFontSize}',
            fontWeight: 'bold',
            fontFamily: 'Arial, sans-serif',
            labelYOffset: 1,
            labelOutlineWidth: 0,
          },
        },
        {
          style: { visible: false },
        },
      ],
      styleContext: {
        hnNumber: (context) => context?.feature?.properties?.hnNumber || '',
        getGraphicWidth: (context) => getMarkerDimensions(context?.feature?.properties?.hnNumber).width,
        getGraphicHeight: (context) => getMarkerDimensions(context?.feature?.properties?.hnNumber).height,
        getExternalGraphic: (context) => {
          const props = context?.feature?.properties;
          const { width, height } = getMarkerDimensions(props?.hnNumber);
          return buildMarkerRectSvgDataUri(width, height, props?.fillColor || '#FFFFFF', 0);
        },
        getFontSize: () => `${settings.markerFontSize}px`,
        getFillOpacity: () => settings.markerFillOpacity,
      },
    });

    // RPP Lines (black outline + cyan colored stroke)
    await sdk.Map.addLayer({
      layerName: LAYER_RPP_LINES,
      zIndexing: true,
      styleRules: [
        {
          predicate: (props, zoomLevel) => zoomLevel >= settings.disableBelowZoom && settings.rppLines && props.type === 'rppLine',
          style: {
            stroke: true,
            fill: false,
            strokeColor: '#000000',
            strokeWidth: 4,
            strokeOpacity: 0.5,
            strokeDashstyle: 'dash',
          },
        },
        {
          style: { visible: false },
        },
      ],
    });

    await sdk.Map.addLayer({
      layerName: `${LAYER_RPP_LINES}_colored`,
      zIndexing: true,
      styleRules: [
        {
          predicate: (props, zoomLevel) => zoomLevel >= settings.disableBelowZoom && settings.rppLines && props.type === 'rppLine',
          style: {
            stroke: true,
            fill: false,
            strokeColor: '${getStrokeColor}',
            strokeWidth: 2,
            strokeOpacity: 1,
            strokeDashstyle: 'dash',
          },
        },
        {
          style: { visible: false },
        },
      ],
      styleContext: {
        getStrokeColor: (context) => context?.feature?.properties?.strokeColor || RPP_COLOR,
      },
    });

    // RPP Markers (auto-sized cyan rectangular markers fitting label text, sharing size/font/opacity sliders with HN markers)
    await sdk.Map.addLayer({
      layerName: LAYER_RPP_MARKERS,
      zIndexing: true,
      styleRules: [
        {
          predicate: (props, zoomLevel) => zoomLevel >= settings.disableBelowZoom && settings.rppNumbers && props.type === 'rppMarker',
          style: {
            externalGraphic: '${getExternalGraphic}',
            graphicWidth: '${getGraphicWidth}',
            graphicHeight: '${getGraphicHeight}',
            graphicOpacity: '${getFillOpacity}',
            label: '${rppNumber}',
            fontColor: '#000000',
            fontSize: '${getFontSize}',
            fontWeight: 'bold',
            fontFamily: 'Arial, sans-serif',
            labelYOffset: 1,
            labelOutlineWidth: 0,
          },
        },
        {
          style: { visible: false },
        },
      ],
      styleContext: {
        rppNumber: (context) => context?.feature?.properties?.rppNumber || '',
        getGraphicWidth: (context) => getMarkerDimensions(context?.feature?.properties?.rppNumber).width,
        getGraphicHeight: (context) => getMarkerDimensions(context?.feature?.properties?.rppNumber).height,
        getExternalGraphic: (context) => {
          const props = context?.feature?.properties;
          const { width, height } = getMarkerDimensions(props?.rppNumber);
          return buildMarkerRectSvgDataUri(width, height, props?.fillColor || RPP_COLOR, 3);
        },
        getFontSize: () => `${settings.markerFontSize}px`,
        getFillOpacity: () => settings.markerFillOpacity,
      },
    });

    // Register layers in the layer switcher
    logDebug(`Creating layer checkboxes: hnLines=${settings.hnLines}, hnNumbers=${settings.hnNumbers}, rppLines=${settings.rppLines}, rppNumbers=${settings.rppNumbers}`);

    await sdk.LayerSwitcher.addLayerCheckbox({
      name: CHECKBOX_NAME_HN_LINES,
      isChecked: settings.hnLines,
    });

    await sdk.LayerSwitcher.addLayerCheckbox({
      name: CHECKBOX_NAME_HN_MARKERS,
      isChecked: settings.hnNumbers,
    });

    await sdk.LayerSwitcher.addLayerCheckbox({
      name: CHECKBOX_NAME_RPP_LINES,
      isChecked: settings.rppLines,
    });

    await sdk.LayerSwitcher.addLayerCheckbox({
      name: CHECKBOX_NAME_RPP_MARKERS,
      isChecked: settings.rppNumbers,
    });

    logDebug('✓ Layers created and registered in WME Map layers');

    // Adjust Z-index to sit above GIS Layers
    await setZIndex();
  }

  // =====================================================================
  // GEOMETRY & GENERATION
  // =====================================================================

  /** Generate HN marker color based on forced/updatedBy state. Returns hex color string. */
  function generateHNColor(hnObject) {
    // Preserve original color logic from legacy script
    // Handle both property and method access patterns
    const isForced = typeof hnObject.isForced === 'function' ? hnObject.isForced() : (hnObject.isForced ?? hnObject.forced);

    const hasUpdatedBy = typeof hnObject.getUpdatedBy === 'function' ? hnObject.getUpdatedBy() : !!hnObject.updatedBy; // Convert to boolean - true if updatedBy exists

    if (isForced) {
      return hasUpdatedBy ? 'orange' : 'red';
    }
    return hasUpdatedBy ? 'white' : 'yellow';
  }

  /** Build a GeoJSON line feature for a house number connection line. */
  function buildHNLineFeature(hnData, segmentData) {
    if (!hnData?.geometry || !segmentData?.geometry) return null;

    // HN coordinates are in WGS84 (EPSG:4326)
    const hnCoords = hnData.geometry.coordinates;

    // Use fractionPoint (the navigation stop point on the segment) if available, otherwise fallback to segment start
    let navCoords = segmentData.geometry.coordinates[0];
    if (hnData.fractionPoint?.coordinates) {
      navCoords = hnData.fractionPoint.coordinates;
    }

    return {
      id: `line_seg${segmentData.id}_hn${hnData.id}`,
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [hnCoords, navCoords],
      },
      properties: {
        segmentId: segmentData.id,
        hnId: hnData.id,
        strokeColor: generateHNColor(hnData),
        type: 'hnLine', // Used by styleRules predicates
      },
    };
  }

  /** Build a GeoJSON point feature for a house number marker with SVG icon. */
  function buildHNMarkerFeature(hnData, segmentId) {
    if (!hnData?.geometry) return null;
    const color = generateHNColor(hnData);

    const colorMap = {
      red: '#FF0000',
      orange: '#FFA500',
      yellow: '#FFD700',
      white: '#FFFFFF',
    };

    return {
      id: `marker_seg${segmentId}_hn${hnData.id}`,
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: hnData.geometry.coordinates,
      },
      properties: {
        segmentId: segmentId,
        hnId: hnData.id,
        hnNumber: hnData.number || '',
        color: color,
        fillColor: colorMap[color] || '#FFFFFF',
        type: 'hnMarker',
      },
    };
  }

  /** Extract anchor [lon, lat] coordinates for a residential venue (Point or Polygon centroid fallback). */
  function getVenueAnchorCoords(venue) {
    if (!venue?.geometry) return null;
    if (venue.geometry.type === 'Point') return venue.geometry.coordinates;
    try {
      return turf.centroid(venue.geometry)?.geometry?.coordinates || null;
    } catch (err) {
      logDebug(`Failed to compute centroid for venue ${venue.id}:`, err);
      return null;
    }
  }

  /** Build GeoJSON line features connecting an RPP to each of its navigation points. */
  function buildRPPLineFeatures(venue) {
    const anchorCoords = getVenueAnchorCoords(venue);
    if (!anchorCoords || !Array.isArray(venue.navigationPoints) || venue.navigationPoints.length === 0) {
      return [];
    }

    const lines = [];
    venue.navigationPoints.forEach((navPoint, idx) => {
      const navCoords = navPoint?.point?.coordinates;
      if (!navCoords) return;
      lines.push({
        id: `line_rpp_${venue.id}_np${idx}`,
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [anchorCoords, navCoords],
        },
        properties: {
          venueId: venue.id,
          strokeColor: navPoint.isPrimary ? RPP_COLOR : RPP_SECONDARY_COLOR,
          type: 'rppLine',
        },
      });
    });
    return lines;
  }

  /** Build a GeoJSON point feature for an RPP circle marker with its house number label. */
  function buildRPPMarkerFeature(venue, houseNumber) {
    const anchorCoords = getVenueAnchorCoords(venue);
    if (!anchorCoords) return null;

    return {
      id: `marker_rpp_${venue.id}`,
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: anchorCoords,
      },
      properties: {
        venueId: venue.id,
        rppNumber: houseNumber || '',
        fillColor: RPP_COLOR,
        type: 'rppMarker',
      },
    };
  }

  // =====================================================================
  // FEATURE RENDERING
  // =====================================================================

  /** Remove all HN features from all layers. */
  async function clearAllHNs() {
    logDebug('Clearing all HN features');
    await sdk.Map.removeAllFeaturesFromLayer({ layerName: LAYER_HN_LINES });
    await sdk.Map.removeAllFeaturesFromLayer({ layerName: `${LAYER_HN_LINES}_colored` });
    await sdk.Map.removeAllFeaturesFromLayer({ layerName: LAYER_HN_MARKERS });
  }

  /** Build and add HN line and marker features to the map layers. */
  async function drawHNs(houseNumbersData) {
    if (!houseNumbersData || houseNumbersData.length === 0) return;

    // Filter to only HNs whose segments are loaded. Sequential loop: an async predicate would be ignored by filter().
    const hnsWithSegments = [];
    for (const hn of houseNumbersData) {
      const segment = await sdk.DataModel.Segments.getById({ segmentId: hn.segmentId });
      if (segment) hnsWithSegments.push(hn);
    }

    if (hnsWithSegments.length < houseNumbersData.length) {
      logDebug(`Drawing ${hnsWithSegments.length}/${houseNumbersData.length} HNs (${houseNumbersData.length - hnsWithSegments.length} segments not yet loaded)`);
    } else {
      logDebug(`Drawing ${hnsWithSegments.length} HNs`);
    }

    const lineFeatures = [];
    const markerFeatures = [];

    for (const hnData of hnsWithSegments) {
      // Skip HNs being edited — let WME's native markers show draft positions
      const hnId = `${hnData.segmentId}/${hnData.number}`;
      if (modifiedHNIds.has(hnId)) {
        logDebug(`Skipping modified HN: ${hnId}`);
        continue;
      }

      try {
        // Get segment data for this HN (may have left the model during the awaits above)
        const segment = await sdk.DataModel.Segments.getById({ segmentId: hnData.segmentId });
        if (!segment) continue;

        // Build line feature
        const lineFeature = buildHNLineFeature(hnData, segment);
        if (lineFeature) {
          lineFeatures.push(lineFeature);
        } else {
          logDebug(`Failed to build line feature for HN ${hnData.number}`);
        }

        // Build marker feature
        const markerFeature = buildHNMarkerFeature(hnData, segment.id);
        if (markerFeature) {
          markerFeatures.push(markerFeature);
        } else {
          logDebug(`Failed to build marker feature for HN ${hnData.number}`);
        }
      } catch (err) {
        logError(`Error building features for HN:`, err);
      }
    }

    // Add features to layers
    if (lineFeatures.length > 0) {
      try {
        logDebug(`Adding ${lineFeatures.length} line features to ${LAYER_HN_LINES}...`);
        await sdk.Map.addFeaturesToLayer({
          features: lineFeatures,
          layerName: LAYER_HN_LINES,
        });
        // Also add to colored layer for the colored stroke effect
        await sdk.Map.addFeaturesToLayer({
          features: lineFeatures,
          layerName: `${LAYER_HN_LINES}_colored`,
        });
        logDebug(`✓ Successfully added ${lineFeatures.length} line features to both layers`);
      } catch (err) {
        logError(`✗ Error adding ${lineFeatures.length} line features:`, err.message || String(err));
      }
    }

    if (markerFeatures.length > 0) {
      try {
        logDebug(`Adding ${markerFeatures.length} marker features to ${LAYER_HN_MARKERS}...`);
        await sdk.Map.addFeaturesToLayer({
          features: markerFeatures,
          layerName: LAYER_HN_MARKERS,
        });
        logDebug(`✓ Successfully added ${markerFeatures.length} marker features`);
      } catch (err) {
        logError(`✗ Error adding ${markerFeatures.length} marker features:`, err.message || String(err));
      }
    }

    logDebug(`Built & Rendered ${lineFeatures.length} lines and ${markerFeatures.length} markers`);
  }

  // =====================================================================
  // DATA PROCESSING
  // =====================================================================

  /** Fetch segments in viewport, compute add/remove sets, and update cache/layers incrementally. */
  async function processSegmentsWithHNs() {
    const zoomLevel = await sdk.Map.getZoomLevel();

    // Below zoom threshold: don't process, cache is preserved for when user zooms back in
    if (zoomLevel < settings.disableBelowZoom) {
      logDebug(`Below zoom threshold (${settings.disableBelowZoom}), skipping process`);
      return;
    }

    // Disabled: clear and return
    if (!settings.hnLines && !settings.hnNumbers) {
      logDebug('Both hnLines and hnNumbers disabled, skipping');
      await clearCache();
      return;
    }

    try {
      // PHASE 2: Smart viewport-based caching
      // Get current segments with house numbers in viewport
      const allSegments = (await sdk.DataModel.Segments.getAll()) || [];
      const currentSegmentIds = new Set(allSegments.filter((s) => s?.hasHouseNumbers === true).map((s) => s.id));

      if (currentSegmentIds.size === 0) {
        logDebug('No segments with house numbers in viewport');
        return;
      }

      // Identify changes
      const toAdd = [...currentSegmentIds].filter((id) => !renderedSegmentIds.has(id));
      const toRemove = [...renderedSegmentIds].filter((id) => !currentSegmentIds.has(id));
      const unchanged = renderedSegmentIds.size - toRemove.length;

      logDebug(`Viewport: ${currentSegmentIds.size} total, +${toAdd.length} new, -${toRemove.length} left, ${unchanged} unchanged (cache)`);

      // Remove old segments (those that left viewport)
      if (toRemove.length > 0) {
        await removeOldSegmentHNs(toRemove);
      }

      // Add new segments (those entering viewport)
      if (toAdd.length > 0) {
        await addNewSegmentHNs(toAdd);
      }

      // Log cache summary
      const totalCachedHNs = [...cachedHNsBySegment.values()].reduce((sum, arr) => sum + arr.length, 0);
      logDebug(`Cache summary: ${renderedSegmentIds.size} segments, ${totalCachedHNs} HNs total`);
    } catch (error) {
      logError(`Error in processSegmentsWithHNs:`, error.message || error);
    }
  }

  // =====================================================================
  // CACHING HELPER FUNCTIONS
  // =====================================================================

  // Rebuilds remove all layer features and then re-add them. With awaits in between, two overlapping
  // rebuilds could interleave and duplicate features, so each rebuild runs after the previous one finishes.
  let rebuildQueue = Promise.resolve();

  /** Body of rebuildLayersFromCache. Call only through rebuildLayersFromCache so rebuilds stay serialized. */
  async function doRebuildLayersFromCache() {
    const lineFeatures = [];
    const markerFeatures = [];

    for (const [segmentId, hnsArray] of cachedHNsBySegment) {
      const segment = await sdk.DataModel.Segments.getById({ segmentId });
      if (!segment) {
        logDebug(`rebuildLayersFromCache: Segment ${segmentId} not found, skipping`);
        continue;
      }

      for (const hnData of hnsArray) {
        // Skip HNs being edited — let WME's native markers show draft positions
        const hnId = `${segmentId}/${hnData.number}`;
        if (modifiedHNIds.has(hnId)) {
          logDebug(`rebuildLayersFromCache: Skipping modified HN ${hnId}`);
          continue;
        }

        try {
          const lineFeature = buildHNLineFeature(hnData, segment);
          if (lineFeature) lineFeatures.push(lineFeature);

          const markerFeature = buildHNMarkerFeature(hnData, segment.id);
          if (markerFeature) markerFeatures.push(markerFeature);
        } catch (err) {
          logError(`Error rebuilding features for HN ${hnData.number}:`, err);
        }
      }
    }

    // Clear and add all features back
    await sdk.Map.removeAllFeaturesFromLayer({ layerName: LAYER_HN_LINES });
    await sdk.Map.removeAllFeaturesFromLayer({ layerName: `${LAYER_HN_LINES}_colored` });
    await sdk.Map.removeAllFeaturesFromLayer({ layerName: LAYER_HN_MARKERS });

    if (lineFeatures.length > 0) {
      await sdk.Map.addFeaturesToLayer({ features: lineFeatures, layerName: LAYER_HN_LINES });
      await sdk.Map.addFeaturesToLayer({ features: lineFeatures, layerName: `${LAYER_HN_LINES}_colored` });
    }

    if (markerFeatures.length > 0) {
      await sdk.Map.addFeaturesToLayer({ features: markerFeatures, layerName: LAYER_HN_MARKERS });
    }

    logDebug(`rebuildLayersFromCache: Re-rendered ${lineFeatures.length} lines and ${markerFeatures.length} markers from cache`);
  }

  /**
   * Rebuild all layers from cachedHNsBySegment map (used after removing segments)
   * Much faster than fetching fresh data since HNs are already cached
   */
  /** Clear layers and rebuild all features from cache (used when segments leave viewport). Queued; never rejects. */
  function rebuildLayersFromCache() {
    rebuildQueue = rebuildQueue.then(doRebuildLayersFromCache).catch((err) => logError('rebuildLayersFromCache failed:', err));
    return rebuildQueue;
  }

  /**
   * Add new segments to cache and render their HNs
   * Only fetches + renders HNs for segments not yet in renderedSegmentIds
   */
  /** Fetch and cache HNs for new segments entering viewport, then render them. */
  async function addNewSegmentHNs(segmentIds) {
    if (!segmentIds || segmentIds.length === 0) return 0;

    const startTime = performance.now();
    const newSegmentIds = segmentIds.filter((id) => !renderedSegmentIds.has(id));

    if (newSegmentIds.length === 0) {
      logDebug('addNewSegmentHNs: All segments already rendered');
      return 0;
    }

    logDebug(`addNewSegmentHNs: Fetching ${newSegmentIds.length} new segments...`);

    // Fetch HNs for new segments in batches
    const BATCH_SIZE = 100;
    const newHNs = [];
    let totalHNCount = 0;

    for (let i = 0; i < newSegmentIds.length; i += BATCH_SIZE) {
      const batch = newSegmentIds.slice(i, i + BATCH_SIZE);
      try {
        const batchHNs = await sdk.DataModel.HouseNumbers.fetchHouseNumbers({ segmentIds: batch });
        if (batchHNs && batchHNs.length > 0) {
          newHNs.push(...batchHNs);

          // Cache HNs by segment ID
          const hnsBySegment = {};
          batchHNs.forEach((hn) => {
            if (!hnsBySegment[hn.segmentId]) hnsBySegment[hn.segmentId] = [];
            hnsBySegment[hn.segmentId].push(hn);
          });

          for (const [segId, hns] of Object.entries(hnsBySegment)) {
            cachedHNsBySegment.set(parseInt(segId), hns);
            totalHNCount += hns.length;
          }
        }
      } catch (err) {
        logError(`addNewSegmentHNs batch error:`, err);
      }
    }

    // Draw the new HNs
    if (newHNs.length > 0) {
      await drawHNs(newHNs);
    }

    // Mark segments as rendered
    newSegmentIds.forEach((id) => renderedSegmentIds.add(id));

    const elapsed = performance.now() - startTime;
    log(`Added ${newSegmentIds.length} segments (${totalHNCount} HNs) in ${elapsed.toFixed(0)}ms`);
    return newSegmentIds.length;
  }

  /**
   * Remove segments that left the viewport
   * Rebuilds layers from remaining cache (faster than full fetch)
   */
  /** Remove segments from cache and rebuild layers from remaining segments. */
  async function removeOldSegmentHNs(segmentIds) {
    if (!segmentIds || segmentIds.length === 0) return 0;

    const startTime = performance.now();
    let removedHNCount = 0;

    for (const segmentId of segmentIds) {
      renderedSegmentIds.delete(segmentId);
      const hnCount = cachedHNsBySegment.get(segmentId)?.length || 0;
      cachedHNsBySegment.delete(segmentId);
      removedHNCount += hnCount;
    }

    // Rebuild layers from remaining cache
    await rebuildLayersFromCache();

    const elapsed = performance.now() - startTime;
    log(`Removed ${segmentIds.length} segments (${removedHNCount} HNs) in ${elapsed.toFixed(0)}ms`);
    return segmentIds.length;
  }

  /**
   * Clear all cache and layers (used on zoom level changes or save events)
   */
  /** Clear all cached segments and HN data, and remove all features from layers. */
  async function clearCache() {
    renderedSegmentIds.clear();
    cachedHNsBySegment.clear();
    await clearAllHNs();
    logDebug('Cache cleared (renderedSegmentIds and cachedHNsBySegment)');
  }

  // =====================================================================
  // RPP (RESIDENTIAL PLACE POINT) PROCESSING & CACHING
  // =====================================================================

  /** Remove all RPP features from all RPP layers. */
  async function clearAllRPPs() {
    logDebug('Clearing all RPP features');
    await sdk.Map.removeAllFeaturesFromLayer({ layerName: LAYER_RPP_LINES });
    await sdk.Map.removeAllFeaturesFromLayer({ layerName: `${LAYER_RPP_LINES}_colored` });
    await sdk.Map.removeAllFeaturesFromLayer({ layerName: LAYER_RPP_MARKERS });
  }

  /** Clear cached RPP data and remove all RPP features from layers. */
  async function clearRPPCache() {
    cachedRPPsById.clear();
    await clearAllRPPs();
    logDebug('RPP cache cleared');
  }

  /** Build a lightweight fingerprint of an RPP's geometry and navigation points to detect changes. */
  function getRPPFingerprint(venue) {
    const geom = venue?.geometry?.coordinates;
    const nps = Array.isArray(venue?.navigationPoints)
      ? venue.navigationPoints.map((np) => `${np?.point?.coordinates?.join(',') ?? ''}:${np?.isPrimary ? 1 : 0}`).join('|')
      : '';
    return `${JSON.stringify(geom)}#${nps}#${venue?.name ?? ''}`;
  }

  /** Safely resolve house number label for an RPP venue. */
  async function getRPPHouseNumber(venue) {
    try {
      const address = await sdk.DataModel.Venues.getAddress({ venueId: venue.id });
      if (address?.houseNumber) return String(address.houseNumber);
    } catch (err) {
      logDebug(`getRPPHouseNumber: unable to read address for venue ${venue.id}:`, err);
    }
    return venue?.name ? String(venue.name) : '';
  }

  let rppRebuildQueue = Promise.resolve();

  /** Body of rebuildRPPLayersFromCache. Call only through rebuildRPPLayersFromCache so rebuilds stay serialized. */
  async function doRebuildRPPLayersFromCache() {
    const lineFeatures = [];
    const markerFeatures = [];

    for (const { venue, houseNumber } of cachedRPPsById.values()) {
      try {
        const lines = buildRPPLineFeatures(venue);
        if (lines.length > 0) lineFeatures.push(...lines);

        const marker = buildRPPMarkerFeature(venue, houseNumber);
        if (marker) markerFeatures.push(marker);
      } catch (err) {
        logError(`Error rebuilding features for RPP ${venue?.id}:`, err);
      }
    }

    await sdk.Map.removeAllFeaturesFromLayer({ layerName: LAYER_RPP_LINES });
    await sdk.Map.removeAllFeaturesFromLayer({ layerName: `${LAYER_RPP_LINES}_colored` });
    await sdk.Map.removeAllFeaturesFromLayer({ layerName: LAYER_RPP_MARKERS });

    if (lineFeatures.length > 0) {
      await sdk.Map.addFeaturesToLayer({ features: lineFeatures, layerName: LAYER_RPP_LINES });
      await sdk.Map.addFeaturesToLayer({ features: lineFeatures, layerName: `${LAYER_RPP_LINES}_colored` });
    }

    if (markerFeatures.length > 0) {
      await sdk.Map.addFeaturesToLayer({ features: markerFeatures, layerName: LAYER_RPP_MARKERS });
    }

    logDebug(`rebuildRPPLayersFromCache: Re-rendered ${lineFeatures.length} RPP lines and ${markerFeatures.length} RPP markers`);
  }

  /** Clear RPP layers and rebuild all RPP features from cache. Queued; never rejects. */
  function rebuildRPPLayersFromCache() {
    rppRebuildQueue = rppRebuildQueue.then(doRebuildRPPLayersFromCache).catch((err) => logError('rebuildRPPLayersFromCache failed:', err));
    return rppRebuildQueue;
  }

  /** Scan loaded venues for residential places (RPPs), update cache delta, and rebuild RPP layers if needed. */
  async function processRPPs() {
    const zoomLevel = await sdk.Map.getZoomLevel();

    if (zoomLevel < settings.disableBelowZoom) {
      logDebug(`Below zoom threshold (${settings.disableBelowZoom}), skipping RPP process`);
      return;
    }

    if (!settings.rppLines && !settings.rppNumbers) {
      logDebug('Both rppLines and rppNumbers disabled, skipping RPP process');
      if (cachedRPPsById.size > 0) await clearRPPCache();
      return;
    }

    try {
      const allVenues = (await sdk.DataModel.Venues.getAll()) || [];
      const rpps = allVenues.filter((v) => v?.isResidential === true);
      const currentIds = new Set(rpps.map((v) => v.id));

      let changed = false;

      // Remove RPPs no longer in viewport/model
      for (const cachedId of [...cachedRPPsById.keys()]) {
        if (!currentIds.has(cachedId)) {
          cachedRPPsById.delete(cachedId);
          changed = true;
        }
      }

      // Add new RPPs or update ones whose geometry/navPoints changed
      for (const venue of rpps) {
        const fingerprint = getRPPFingerprint(venue);
        const existing = cachedRPPsById.get(venue.id);
        if (!existing || existing.fingerprint !== fingerprint) {
          const houseNumber = await getRPPHouseNumber(venue);
          cachedRPPsById.set(venue.id, { venue, houseNumber, fingerprint });
          changed = true;
        }
      }

      if (changed) {
        await rebuildRPPLayersFromCache();
      }
      logDebug(`RPP cache summary: ${cachedRPPsById.size} RPPs`);
    } catch (error) {
      logError('Error in processRPPs:', error.message || error);
    }
  }

  /** Refresh specific venue IDs in the RPP cache after live venue add/change events. */
  async function refreshRPPsByIds(venueIds) {
    if (!venueIds || venueIds.length === 0) return;

    const zoomLevel = await sdk.Map.getZoomLevel();
    if (zoomLevel < settings.disableBelowZoom || (!settings.rppLines && !settings.rppNumbers)) return;

    let changed = false;
    for (const venueId of venueIds) {
      try {
        const venue = await sdk.DataModel.Venues.getById({ venueId });
        if (venue?.isResidential === true) {
          const houseNumber = await getRPPHouseNumber(venue);
          const fingerprint = getRPPFingerprint(venue);
          cachedRPPsById.set(venue.id, { venue, houseNumber, fingerprint });
          changed = true;
        } else if (cachedRPPsById.has(venueId)) {
          cachedRPPsById.delete(venueId);
          changed = true;
        }
      } catch (err) {
        logDebug(`refreshRPPsByIds: skipping venue ${venueId}:`, err);
      }
    }

    if (changed) {
      await rebuildRPPLayersFromCache();
    }
  }

  // =====================================================================
  // HOUSE NUMBER NUDGE FEATURE
  // =====================================================================

  /**
   * Get nudgeable house numbers from currently-selected WME segments.
   * Returns only orange HNs (forced & updated) from segments in the viewport cache.
   */
  async function getNudgeableHousNumbers() {
    const selection = await sdk.Editing.getSelection();

    // Validate selection exists and is of type 'segment'
    if (!selection || selection.objectType !== 'segment' || !selection.ids || selection.ids.length === 0) {
      const reason = !selection ? 'No selection' : selection.objectType ? `Selection is ${selection.objectType}(s), not segments` : 'No IDs in selection';
      return { houseNumbers: [], segmentCount: 0, hnCount: 0, success: false, message: `Cannot nudge: ${reason}` };
    }

    const selectedSegmentIds = selection.ids.filter((id) => typeof id === 'number');
    if (selectedSegmentIds.length === 0) {
      return { houseNumbers: [], segmentCount: 0, hnCount: 0, success: false, message: 'No valid segment IDs in selection' };
    }

    const nudgeableHNs = [];
    let segmentWithHNCount = 0;

    for (const segmentId of selectedSegmentIds) {
      const segmentHNs = cachedHNsBySegment.get(segmentId);
      if (!segmentHNs || segmentHNs.length === 0) continue;

      segmentWithHNCount += 1;

      // Filter for yellow HNs only (updated & untouched)
      const yellowHNs = segmentHNs.filter((hn) => {
        const isForced = typeof hn.isForced === 'function' ? hn.isForced() : (hn.isForced ?? hn.forced);
        const hasUpdatedBy = typeof hn.getUpdatedBy === 'function' ? hn.getUpdatedBy() : !!hn.updatedBy;
        return !isForced && !hasUpdatedBy;
      });

      nudgeableHNs.push(...yellowHNs);
    }

    if (nudgeableHNs.length === 0) {
      return {
        houseNumbers: [],
        segmentCount: segmentWithHNCount,
        hnCount: 0,
        success: false,
        message: `No yellow HNs found on ${segmentWithHNCount} selected segment(s)`,
      };
    }

    return {
      houseNumbers: nudgeableHNs,
      segmentCount: segmentWithHNCount,
      hnCount: nudgeableHNs.length,
      success: true,
      message: `Found ${nudgeableHNs.length} orange HN(s) on ${segmentWithHNCount} segment(s)`,
    };
  }

  /**
   * Apply micro-offset to house numbers (nudge longitude by ±1 in 6th decimal place).
   * This triggers WME's edit state without meaningfully changing HN location.
   * Returns summary of successes and failures.
   */
  async function nudgeHouseNumbers(houseNumbers) {
    if (!houseNumbers || houseNumbers.length === 0) {
      return { succeeded: 0, failed: 0, errors: [] };
    }

    const results = { succeeded: 0, failed: 0, errors: [] };

    for (const hn of houseNumbers) {
      try {
        // Extract current coordinates
        const currentCoords = hn.geometry?.coordinates;
        if (!currentCoords || !Array.isArray(currentCoords) || currentCoords.length < 2) {
          results.failed += 1;
          results.errors.push(`HN ${hn.id}: Invalid geometry`);
          continue;
        }

        const [lon, lat] = currentCoords;

        // Nudge: increment longitude by 1 in the 6th decimal place (~1-2 feet)
        const nudgedLon = Math.round(lon * 1000000) / 1000000 + 0.000001;

        // Create new Point geometry
        const newPoint = {
          type: 'Point',
          coordinates: [nudgedLon, lat],
        };

        // SCRIPT-DEBUG (temporary): compare cached HN, segment lookup, and a fresh fetch for the same segment
        // console.log('SCRIPT-DEBUG nudge', {
        //   id: hn.id, number: hn.number, segmentId: hn.segmentId, idType: typeof hn.id,
        //   cachedHn: hn,
        //   segmentFound: !!(await sdk.DataModel.Segments.getById({ segmentId: hn.segmentId })),
        //   freshHNsOnSegment: (await sdk.DataModel.HouseNumbers.fetchHouseNumbers({ segmentIds: [hn.segmentId] })).map((h) => ({ id: h.id, number: h.number, segmentId: h.segmentId })),
        // });

        // Call SDK to move the HN (awaited so a rejection is counted as a failure, not left unhandled)
        await sdk.DataModel.HouseNumbers.moveHouseNumber({
          houseNumberId: hn.id,
          point: newPoint,
          segmentId: hn.segmentId,
        });

        // Track as nudged in modifiedHNIds and modifiedHNOps
        modifiedHNIds.add(hn.id);
        modifiedHNOps.set(hn.id, 'nudged');

        results.succeeded += 1;
        logDebug(`Nudged HN ${hn.id} (${hn.number || '?'}): [${lon}, ${lat}] → [${nudgedLon}, ${lat}]`);
      } catch (err) {
        results.failed += 1;
        results.errors.push(`HN ${hn.id}: ${err.message}`);
        logError(`Failed to nudge HN ${hn.id}:`, err);
      }
    }

    return results;
  }

  /**
   * Whether the user may use the nudge feature: Country Managers, Area Managers (Level 5+), or Rank 6+ editors.
   * `rank` is zero-based, so `rank >= 4` is Level 5+ and `rank >= 5` is Rank 6+.
   */
  function canNudge(userInfo) {
    return !!userInfo && !!(userInfo.isCountryManager || (userInfo.isAreaManager && userInfo.rank >= 4) || userInfo.rank >= 5);
  }

  /**
   * Main handler for "Nudge" button click.
   * Gets nudgeable HNs, confirms with user, applies nudge, and shows results via WazeWrap alerts.
   */
  async function handleNudgeClick() {
    // Validate user authorization
    const userInfo = await sdk.State.getUserInfo();
    if (!canNudge(userInfo)) {
      WazeWrap.Alerts.error(_SCRIPT_LONG_NAME, 'Cannot nudge: not authorized.');
      return;
    }

    // Get nudgeable HNs
    const result = await getNudgeableHousNumbers();

    if (!result.success) {
      WazeWrap.Alerts.error(_SCRIPT_LONG_NAME, result.message);
      return;
    }

    // Nudging only works while WME's native House Numbers layer is visible
    const nativeHNVisible = await sdk.LayerSwitcher.getWMELayerVisibility({ layerName: 'houseNumbers' });
    if (!nativeHNVisible) {
      WazeWrap.Alerts.error(_SCRIPT_LONG_NAME, 'Turn on WME\'s native House Numbers layer, then try again. Nudging does not work while it is off.');
      return;
    }

    // Confirm with user
    const confirmMsg = `Nudge ${result.hnCount} yellow HN(s) on ${result.segmentCount} segment(s)?`;
    WazeWrap.Alerts.confirm(_SCRIPT_LONG_NAME, confirmMsg, async () => {
      // Apply nudge
      const nudgeResults = await nudgeHouseNumbers(result.houseNumbers);

      // Show results
      if (nudgeResults.failed > 0) {
        const resultMsg = `Nudged ${nudgeResults.succeeded}/${result.hnCount} HNs. ${nudgeResults.failed} failed.`;
        WazeWrap.Alerts.error(_SCRIPT_LONG_NAME, resultMsg);
        if (nudgeResults.errors.length > 0) {
          logDebug('Nudge errors:', nudgeResults.errors.join('; '));
        }
      } else {
        const resultMsg = `Successfully nudged ${nudgeResults.succeeded} HN(s)!`;
        logDebug( resultMsg);
        //WazeWrap.Alerts.info(_SCRIPT_LONG_NAME, resultMsg);
      }

      // Refresh map display
      await rebuildLayersFromCache();
    });
  }

  // =====================================================================
  // EVENT LISTENERS
  // =====================================================================

  /** Ensure WME's native Places group and Residential Places layer checkboxes are enabled so WME loads RPP venues. */
  function ensureNativeResidentialLayerEnabled() {
    const placesGroupCheckbox = document.querySelector('#layer-switcher-group_places');
    if (placesGroupCheckbox) {
      const groupChecked =
        placesGroupCheckbox.checked ||
        placesGroupCheckbox.hasAttribute('checked') ||
        placesGroupCheckbox.getAttribute('aria-checked') === 'true';
      if (!groupChecked) {
        placesGroupCheckbox.click();
        log('✓ Activated native Places layer group');
      }
    }

    const rppCheckbox = document.querySelector('#layer-switcher-item_residential_places');
    if (rppCheckbox) {
      const isChecked =
        rppCheckbox.checked ||
        rppCheckbox.hasAttribute('checked') ||
        rppCheckbox.getAttribute('aria-checked') === 'true';
      if (!isChecked) {
        rppCheckbox.click();
        log('✓ Activated native Residential Places layer');
      } else {
        logDebug('Residential Places layer already active');
      }
    } else {
      logDebug('Residential Places layer checkbox not found in DOM');
    }
  }

  /** Register SDK event listeners for map data, segment saves, zoom changes, and layer toggles. */
  async function setupEventListeners() {
    logDebug('Setting up event listeners');

    // Enable click detection on HN and RPP marker layers
    await sdk.Events.trackLayerEvents({ layerName: LAYER_HN_MARKERS });
    await sdk.Events.trackLayerEvents({ layerName: LAYER_RPP_MARKERS });

    // Track live venue changes so RPP lines/markers stay in sync with edits
    await sdk.Events.trackDataModelEvents({ dataModelName: 'venues' });

    // Handle clicks on HN markers (activate native HN layer) and RPP markers (toggle native Residential layer)
    sdk.Events.on({
      eventName: 'wme-layer-feature-clicked',
      eventHandler: (payload) => {
        if (payload.layerName === LAYER_HN_MARKERS) {
          // Native HN layer checkbox is not exposed via SDK, so click DOM directly
          const hnCheckbox = document.querySelector('#layer-switcher-item_house_numbers');
          if (hnCheckbox) {
            // Only activate if not already checked
            const isChecked = hnCheckbox.hasAttribute('checked') || hnCheckbox.getAttribute('aria-checked') === 'true';
            if (!isChecked) {
              hnCheckbox.click();
              log('✓ Activated native House numbers layer');
            } else {
              logDebug('House numbers layer already active');
            }
          } else {
            logDebug('House numbers layer checkbox not found in DOM');
          }
          return;
        }

        if (payload.layerName === LAYER_RPP_MARKERS) {
          ensureNativeResidentialLayerEnabled();
        }
      },
    });

    // Map data loaded — fires when WME fetches segments/venues from server
    sdk.Events.on({
      eventName: 'wme-map-data-loaded',
      eventHandler: safe(async () => {
        await processSegmentsWithHNs();
        await processRPPs();
      }),
    });

    // Live venue add/change/remove events for RPPs
    sdk.Events.on({
      eventName: 'wme-data-model-objects-added',
      eventHandler: safe(async ({ dataModelName, objectIds }) => {
        if (dataModelName === 'venues') {
          await refreshRPPsByIds(objectIds);
        }
      }),
    });

    sdk.Events.on({
      eventName: 'wme-data-model-objects-changed',
      eventHandler: safe(async ({ dataModelName, objectIds }) => {
        if (dataModelName === 'venues') {
          await refreshRPPsByIds(objectIds);
        }
      }),
    });

    sdk.Events.on({
      eventName: 'wme-data-model-objects-removed',
      eventHandler: safe(async ({ dataModelName, objectIds }) => {
        if (dataModelName !== 'venues' || !objectIds?.length) return;
        let removed = false;
        for (const id of objectIds) {
          if (cachedRPPsById.delete(id)) removed = true;
        }
        if (removed) {
          await rebuildRPPLayersFromCache();
        }
      }),
    });

    // Refresh modified HNs when save completes
    sdk.Events.on({
      eventName: 'wme-save-finished',
      eventHandler: safe(async (event) => {
        if (!event.success || modifiedHNIds.size === 0) {
          logDebug(`Save finished but no modified HNs to refresh (success=${event.success}, modifiedHNs=${modifiedHNIds.size})`);
          return;
        }

        logDebug(`Save finished! Refreshing ${modifiedHNIds.size} modified HNs`);

        // Check if any HNs were added (they have a different ID format, just a number, or operation type is "added")
        const hasAddedHNs = [...modifiedHNIds].some((hnId) => {
          const isNumeric = typeof hnId === 'number' || (typeof hnId === 'string' && !/\//.test(hnId));
          const isAddedOp = modifiedHNOps.get(hnId) === 'added';
          return isNumeric || isAddedOp;
        });

        if (hasAddedHNs) {
          logDebug(`New HNs detected; doing full viewport refresh`);
          // For added HNs, we don't know which segment they belong to until we re-fetch all segments
          modifiedHNIds.clear();
          modifiedHNOps.clear();
          await clearCache();
          await processSegmentsWithHNs();
          log(`✓ HN display updated after save`);
          return;
        }

        // Extract segment IDs from modified HNs (format: "segmentID/hnNumber")
        const modifiedSegmentIds = new Set(
          [...modifiedHNIds]
            .map((hnId) => {
              // Skip non-string IDs (added HNs are numbers, shouldn't reach here, but be defensive)
              if (typeof hnId !== 'string') {
                logDebug(`Skipping non-string HN ID: ${hnId}`);
                return null;
              }
              const parts = hnId.split('/');
              return parts.length === 2 ? parseInt(parts[0], 10) : null;
            })
            .filter((id) => id !== null),
        );

        try {
          // Fetch fresh HN data for modified segments (now persisted)
          const updatedHNs = await sdk.DataModel.HouseNumbers.fetchHouseNumbers({
            segmentIds: Array.from(modifiedSegmentIds),
          });

          logDebug(`Fetched ${updatedHNs?.length || 0} HNs from API`);

          // Build set of HN IDs that should exist after save
          const apiHNIds = new Set(updatedHNs?.map((hn) => hn.id) || []);

          if (updatedHNs && updatedHNs.length > 0) {
            // Update cache with fresh persisted data
            updatedHNs.forEach((hn) => {
              const segId = hn.segmentId;
              const existing = cachedHNsBySegment.get(segId) || [];
              // Replace old HN with updated one (by ID), or add if new
              const filtered = existing.filter((h) => h.id !== hn.id);
              filtered.push(hn);
              cachedHNsBySegment.set(segId, filtered);

              // For new HNs: ensure segment is marked as rendered so we don't re-fetch it
              if (!renderedSegmentIds.has(segId)) {
                renderedSegmentIds.add(segId);
                logDebug(`Added segment ${segId} to rendered set (new HN)`);
              }
            });

            logDebug(`Updated cache: ${updatedHNs.length} HNs with persisted data`);
          }

          // Handle deleted HNs: remove any HNs from cache that were in modifiedHNIds but aren't in the fresh API response
          for (const modifiedHNId of modifiedHNIds) {
            const [segIdStr, hnNumber] = modifiedHNId.split('/');
            const segId = parseInt(segIdStr, 10);
            const cachedHNs = cachedHNsBySegment.get(segId);

            if (cachedHNs) {
              const beforeCount = cachedHNs.length;
              // Remove HNs that are no longer in the API response (i.e., they were deleted)
              const filtered = cachedHNs.filter((h) => {
                // Check if this HN exists in the fresh API response
                return updatedHNs?.some((apiHN) => apiHN.id === h.id);
              });

              if (filtered.length < beforeCount) {
                const removedCount = beforeCount - filtered.length;
                logDebug(`Removed ${removedCount} deleted HN(s) from segment ${segId}`);
                cachedHNsBySegment.set(segId, filtered);
              }
            }
          }
        } catch (err) {
          logError(`Error re-fetching modified segments after save:`, err);
        }

        // Clear modification tracking and rebuild layers
        modifiedHNIds.clear();
        modifiedHNOps.clear();
        await rebuildLayersFromCache();
        log(`✓ HN display updated after save`);
      }),
    });

    // Zoom level changed — toggle visibility based on threshold, preserve cache
    sdk.Events.on({
      eventName: 'wme-map-zoom-changed',
      eventHandler: safe(async () => {
        const zoomLevel = await sdk.Map.getZoomLevel();
        const threshold = settings.disableBelowZoom;
        logDebug(`Zoom level changed to: ${zoomLevel}`);

        if (zoomLevel >= threshold) {
          // Above threshold: ensure layers visible and process segments/RPPs
          await sdk.Map.setLayerVisibility({ layerName: LAYER_HN_LINES, visibility: settings.hnLines });
          await sdk.Map.setLayerVisibility({ layerName: `${LAYER_HN_LINES}_colored`, visibility: settings.hnLines });
          await sdk.Map.setLayerVisibility({ layerName: LAYER_HN_MARKERS, visibility: settings.hnNumbers });
          await sdk.Map.setLayerVisibility({ layerName: LAYER_RPP_LINES, visibility: settings.rppLines });
          await sdk.Map.setLayerVisibility({ layerName: `${LAYER_RPP_LINES}_colored`, visibility: settings.rppLines });
          await sdk.Map.setLayerVisibility({ layerName: LAYER_RPP_MARKERS, visibility: settings.rppNumbers });
          await processSegmentsWithHNs(); // Smart cache handles viewport delta
          await processRPPs();
        } else {
          // Below threshold: hide layers but keep cache intact for when user zooms back in
          logDebug(`Below zoom threshold (${threshold}), hiding layers but preserving cache`);
          await sdk.Map.setLayerVisibility({ layerName: LAYER_HN_LINES, visibility: false });
          await sdk.Map.setLayerVisibility({ layerName: `${LAYER_HN_LINES}_colored`, visibility: false });
          await sdk.Map.setLayerVisibility({ layerName: LAYER_HN_MARKERS, visibility: false });
          await sdk.Map.setLayerVisibility({ layerName: LAYER_RPP_LINES, visibility: false });
          await sdk.Map.setLayerVisibility({ layerName: `${LAYER_RPP_LINES}_colored`, visibility: false });
          await sdk.Map.setLayerVisibility({ layerName: LAYER_RPP_MARKERS, visibility: false });
        }
      }),
    });

    // Layer switcher checkbox toggled
    sdk.Events.on({
      eventName: 'wme-layer-checkbox-toggled',
      eventHandler: safe(async (checkboxInfo) => {
        logDebug(`Layer checkbox event:`, checkboxInfo);

        if (checkboxInfo.name === CHECKBOX_NAME_HN_LINES) {
          settings.hnLines = checkboxInfo.checked;
          logDebug(`HN Lines layer toggled: ${checkboxInfo.checked}`);
          // Set layer visibility directly
          await sdk.Map.setLayerVisibility({ layerName: LAYER_HN_LINES, visibility: checkboxInfo.checked });
          await sdk.Map.setLayerVisibility({ layerName: `${LAYER_HN_LINES}_colored`, visibility: checkboxInfo.checked });
          // Redraw to re-evaluate predicates
          await sdk.Map.redrawLayer({ layerName: LAYER_HN_LINES });
          await sdk.Map.redrawLayer({ layerName: `${LAYER_HN_LINES}_colored` });
          await saveSettings();
        }
        if (checkboxInfo.name === CHECKBOX_NAME_HN_MARKERS) {
          settings.hnNumbers = checkboxInfo.checked;
          logDebug(`HN Numbers layer toggled: ${checkboxInfo.checked}`);
          // Set layer visibility directly
          await sdk.Map.setLayerVisibility({ layerName: LAYER_HN_MARKERS, visibility: checkboxInfo.checked });
          // Redraw to re-evaluate predicates
          await sdk.Map.redrawLayer({ layerName: LAYER_HN_MARKERS });
          await saveSettings();
        }
        if (checkboxInfo.name === CHECKBOX_NAME_RPP_LINES) {
          settings.rppLines = checkboxInfo.checked;
          logDebug(`RPP Lines layer toggled: ${checkboxInfo.checked}`);
          await sdk.Map.setLayerVisibility({ layerName: LAYER_RPP_LINES, visibility: checkboxInfo.checked });
          await sdk.Map.setLayerVisibility({ layerName: `${LAYER_RPP_LINES}_colored`, visibility: checkboxInfo.checked });
          if (checkboxInfo.checked && cachedRPPsById.size === 0) {
            await processRPPs();
          } else {
            await sdk.Map.redrawLayer({ layerName: LAYER_RPP_LINES });
            await sdk.Map.redrawLayer({ layerName: `${LAYER_RPP_LINES}_colored` });
          }
          await saveSettings();
        }
        if (checkboxInfo.name === CHECKBOX_NAME_RPP_MARKERS) {
          settings.rppNumbers = checkboxInfo.checked;
          logDebug(`RPP Numbers layer toggled: ${checkboxInfo.checked}`);
          if (checkboxInfo.checked) {
            ensureNativeResidentialLayerEnabled();
          }
          await sdk.Map.setLayerVisibility({ layerName: LAYER_RPP_MARKERS, visibility: checkboxInfo.checked });
          if (checkboxInfo.checked && cachedRPPsById.size === 0) {
            await processRPPs();
          } else {
            await sdk.Map.redrawLayer({ layerName: LAYER_RPP_MARKERS });
          }
          await saveSettings();
        }
      }),
    });

    // Track real-time HN edits (moved, updated, deleted, added)
    // These fire before save; we skip rendering modified HNs and let WME's native markers show drafts
    sdk.Events.on({
      eventName: 'wme-house-number-moved',
      eventHandler: safe(async (payload) => {
        modifiedHNIds.add(payload.houseNumberId);
        modifiedHNOps.set(payload.houseNumberId, 'moved');
        logDebug(`HN moved: ${payload.houseNumberId}`);
        await rebuildLayersFromCache();
      }),
    });

    sdk.Events.on({
      eventName: 'wme-house-number-updated',
      eventHandler: safe(async (payload) => {
        modifiedHNIds.add(payload.houseNumberId);
        modifiedHNOps.set(payload.houseNumberId, 'updated');
        logDebug(`HN updated: ${payload.houseNumberId}`);
        await rebuildLayersFromCache();
      }),
    });

    sdk.Events.on({
      eventName: 'wme-house-number-deleted',
      eventHandler: safe(async (payload) => {
        modifiedHNIds.add(payload.houseNumberId);
        modifiedHNOps.set(payload.houseNumberId, 'deleted');
        logDebug(`HN deleted: ${payload.houseNumberId}`);
        await rebuildLayersFromCache();
      }),
    });

    sdk.Events.on({
      eventName: 'wme-house-number-added',
      eventHandler: safe(async (payload) => {
        modifiedHNIds.add(payload.houseNumberId);
        modifiedHNOps.set(payload.houseNumberId, 'added');
        logDebug(`HN added: ${payload.houseNumberId}`);
        await rebuildLayersFromCache();
      }),
    });
  }

  // =====================================================================
  // SHORTCUTS
  // =====================================================================

  /** Shortcut callback to toggle HN lines layer visibility. */
  async function onToggleHNLinesShortcut() {
    try {
      settings.hnLines = !settings.hnLines;

      // Update map rendering
      await sdk.Map.setLayerVisibility({ layerName: LAYER_HN_LINES, visibility: settings.hnLines });
      await sdk.Map.setLayerVisibility({ layerName: `${LAYER_HN_LINES}_colored`, visibility: settings.hnLines });

      // Update sidebar checkbox state
      await sdk.LayerSwitcher.setLayerCheckboxChecked({ name: CHECKBOX_NAME_HN_LINES, isChecked: settings.hnLines });

      await sdk.Map.redrawLayer({ layerName: LAYER_HN_LINES });
      await sdk.Map.redrawLayer({ layerName: `${LAYER_HN_LINES}_colored` });
      await saveSettings();
    } catch (err) {
      logError('Error toggling HN Lines layer:', err);
    }
  }

  /** Shortcut callback to toggle HN numbers layer visibility. */
  async function onToggleHNNumbersShortcut() {
    try {
      settings.hnNumbers = !settings.hnNumbers;

      // Update map rendering
      await sdk.Map.setLayerVisibility({ layerName: LAYER_HN_MARKERS, visibility: settings.hnNumbers });

      // Update sidebar checkbox state
      await sdk.LayerSwitcher.setLayerCheckboxChecked({ name: CHECKBOX_NAME_HN_MARKERS, isChecked: settings.hnNumbers });

      await sdk.Map.redrawLayer({ layerName: LAYER_HN_MARKERS });
      await saveSettings();
    } catch (err) {
      logError('Error toggling HN Numbers layer:', err);
    }
  }

  /** Shortcut callback to toggle RPP lines layer visibility. */
  async function onToggleRPPLinesShortcut() {
    try {
      settings.rppLines = !settings.rppLines;

      await sdk.Map.setLayerVisibility({ layerName: LAYER_RPP_LINES, visibility: settings.rppLines });
      await sdk.Map.setLayerVisibility({ layerName: `${LAYER_RPP_LINES}_colored`, visibility: settings.rppLines });

      await sdk.LayerSwitcher.setLayerCheckboxChecked({ name: CHECKBOX_NAME_RPP_LINES, isChecked: settings.rppLines });

      if (settings.rppLines && cachedRPPsById.size === 0) {
        await processRPPs();
      } else {
        await sdk.Map.redrawLayer({ layerName: LAYER_RPP_LINES });
        await sdk.Map.redrawLayer({ layerName: `${LAYER_RPP_LINES}_colored` });
      }
      await saveSettings();
    } catch (err) {
      logError('Error toggling RPP Lines layer:', err);
    }
  }

  /** Shortcut callback to toggle RPP numbers layer visibility. */
  async function onToggleRPPNumbersShortcut() {
    try {
      settings.rppNumbers = !settings.rppNumbers;

      if (settings.rppNumbers) {
        ensureNativeResidentialLayerEnabled();
      }

      await sdk.Map.setLayerVisibility({ layerName: LAYER_RPP_MARKERS, visibility: settings.rppNumbers });

      await sdk.LayerSwitcher.setLayerCheckboxChecked({ name: CHECKBOX_NAME_RPP_MARKERS, isChecked: settings.rppNumbers });

      if (settings.rppNumbers && cachedRPPsById.size === 0) {
        await processRPPs();
      } else {
        await sdk.Map.redrawLayer({ layerName: LAYER_RPP_MARKERS });
      }
      await saveSettings();
    } catch (err) {
      logError('Error toggling RPP Numbers layer:', err);
    }
  }

  /** Register keyboard shortcuts for toggling HN and RPP layers, with conflict detection and key binding restoration. */
  async function setupShortcuts() {
    logDebug('Setting up shortcuts');

    const shortcutDefs = [
      {
        id: 'ToggleHNNavPointsShortcut',
        desc: 'Toggle HN NavPoints Lines',
        settingsKey: 'toggleHNNavPointsShortcut',
        defaultKey: 'S+N',
        cb: onToggleHNLinesShortcut,
      },
      {
        id: 'ToggleHNNumbersShortcut',
        desc: 'Toggle HN NavPoints Numbers',
        settingsKey: 'toggleHNNavPointsNumbersShortcut',
        defaultKey: 'S+M',
        cb: onToggleHNNumbersShortcut,
      },
      {
        id: 'ToggleRPPNavPointsShortcut',
        desc: 'Toggle RPP NavPoints Lines',
        settingsKey: 'toggleRPPNavPointsShortcut',
        defaultKey: null,
        cb: onToggleRPPLinesShortcut,
      },
      {
        id: 'ToggleRPPNumbersShortcut',
        desc: 'Toggle RPP NavPoints Numbers',
        settingsKey: 'toggleRPPNavPointsNumbersShortcut',
        defaultKey: null,
        cb: onToggleRPPNumbersShortcut,
      },
    ];

    for (const sc of shortcutDefs) {
      // Delete old registration on script reload
      if (await sdk.Shortcuts.isShortcutRegistered({ shortcutId: sc.id })) {
        await sdk.Shortcuts.deleteShortcut({ shortcutId: sc.id });
      }

      // Normalize stored shortcut
      settings[sc.settingsKey] = _normalizeShortcut(settings[sc.settingsKey]);

      // Restore default if not set
      if (settings[sc.settingsKey].combo == null && sc.defaultKey) {
        settings[sc.settingsKey] = _normalizeShortcut(sc.defaultKey);
      }

      // Check for key conflicts BEFORE attempting to register
      let shortcutKeys = settings[sc.settingsKey].combo;
      if (shortcutKeys && (await sdk.Shortcuts.areShortcutKeysInUse({ shortcutKeys }))) {
        logDebug(`"${sc.desc}" key conflict (${shortcutKeys}), registering without key`);
        shortcutKeys = null;
        settings[sc.settingsKey] = { raw: null, combo: null };
      }

      try {
        await sdk.Shortcuts.createShortcut({
          shortcutId: sc.id,
          description: sc.desc,
          callback: sc.cb,
          shortcutKeys,
        });
      } catch (ex) {
        logError(`Unable to register shortcut ${sc.id}:`, ex);
      }
    }

    logDebug(`Shortcuts setup complete (${shortcutDefs.length} shortcuts processed)`);
  }

  // =====================================================================
  // SIDEBAR UI
  // =====================================================================

  /** Create sidebar panel with marker styling controls and layer checkboxes. */
  async function setupUI() {
    logDebug('Setting up sidebar UI');

    const { tabLabel, tabPane } = await sdk.Sidebar.registerScriptTab({
      tabName: 'HN-NavPoints',
      tabLabel: 'HN NavPoints',
    });

    tabLabel.innerHTML = '<i class="w-icon w-icon-location" style="font-size:15px;padding-top:4px;"></i>';
    tabLabel.title = _SCRIPT_SHORT_NAME;

    // ── CSS (scoped to .wme-hnp-panel) ─────────────────────────────────
    const style = document.createElement('style');
    style.textContent = [
      '.wme-hnp-panel { padding: 8px; box-sizing: border-box; }',
      '.wme-hnp-panel .hnp-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; padding: 8px 10px; background: linear-gradient(135deg, #006bb3, #0052a3); color: #fff; border-radius: 8px; }',
      '.wme-hnp-panel .hnp-header-left { display: flex; align-items: center; gap: 6px; }',
      '.wme-hnp-panel .hnp-header-icon { color: #fff; font-size: 1.2em; }',
      '.wme-hnp-panel .hnp-header-name { font-weight: 700; font-size: 13px; color: #fff; }',
      '.wme-hnp-panel .hnp-header-version { font-size: 10px; opacity: 0.8; color: #fff; }',
      '.wme-hnp-panel .hnp-card { border: 1px solid var(--hairline, #ddd); border-radius: 8px; margin-bottom: 8px; overflow: hidden; }',
      '.wme-hnp-panel .hnp-card-header { display: flex; align-items: center; gap: 7px; padding: 7px 10px; font-weight: 700; font-size: 11px; text-transform: uppercase; letter-spacing: 0.03em; border-bottom: 1px solid var(--hairline, #ddd); background: linear-gradient(135deg, #f8f9fa, #f0f1f3); color: #333; }',
      '.wme-hnp-panel .hnp-card-header:hover { background: linear-gradient(135deg, #f0f1f3, #e8eaed); }',
      '.wme-hnp-panel .hnp-card-header i { color: #006bb3; font-size: 11px; width: 14px; text-align: center; }',
      '.wme-hnp-panel .hnp-card-body { padding: 2px 0; }',
      '.wme-hnp-panel .hnp-row { display: flex; justify-content: space-between; align-items: center; padding: 5px 10px; min-height: 32px; box-sizing: border-box; }',
      '.wme-hnp-panel .hnp-row-label { flex: 1; font-size: 12px; padding-right: 8px; line-height: 1.3; }',
      '.wme-hnp-panel input[type="number"] { font-size: 12px; border: 1px solid var(--hairline, #ccc); border-radius: 4px; padding: 3px 5px; width: 60px; text-align: right; box-sizing: border-box; background: var(--background_default, #fff); color: var(--content_default, #333); }',
      '.wme-hnp-panel select { font-size: 12px; border: 1px solid var(--hairline, #ccc); border-radius: 4px; padding: 4px 6px; box-sizing: border-box; background: var(--background_default, #fff); color: var(--content_default, #333); cursor: pointer; }',
      '.wme-hnp-panel .hnp-toggle { position: relative; display: inline-block; width: 34px; height: 18px; flex-shrink: 0; }',
      '.wme-hnp-panel .hnp-toggle input { opacity: 0; width: 0; height: 0; position: absolute; }',
      '.wme-hnp-panel .hnp-toggle-slider { position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: #ccc; border-radius: 18px; transition: background-color 0.2s; }',
      '.wme-hnp-panel .hnp-toggle-slider:before { position: absolute; content: ""; height: 12px; width: 12px; left: 3px; bottom: 3px; background-color: white; border-radius: 50%; transition: transform 0.2s; }',
      '.wme-hnp-panel .hnp-toggle input:checked + .hnp-toggle-slider { background-color: #00bd00; }',
      '.wme-hnp-panel .hnp-toggle input:checked + .hnp-toggle-slider:before { transform: translateX(16px); }',
      '.wme-hnp-panel .hnp-legend { padding: 2px 0; }',
      '.wme-hnp-panel .hnp-legend-item { display: flex; align-items: center; gap: 8px; padding: 5px 10px 5px 20px; min-height: 28px; font-size: 11px; }',
      '.wme-hnp-panel .hnp-legend-color { width: 14px; height: 14px; border-radius: 2px; border: 1px solid rgba(0,0,0,0.2); flex-shrink: 0; }',
      '[wz-theme="dark"] .wme-hnp-panel .hnp-header { background: linear-gradient(135deg, #0052a3, #003d7a); }',
      '[wz-theme="dark"] .wme-hnp-panel .hnp-card-header { background: linear-gradient(135deg, #2a2c30, #202124); color: #e8eaed; }',
      '[wz-theme="dark"] .wme-hnp-panel .hnp-card-header:hover { background: linear-gradient(135deg, #333538, #2a2c30); }',
      '[wz-theme="dark"] .wme-hnp-panel .hnp-card-header i { color: #33ccff; }',
    ].join('\n');

    // ── Helper functions ───────────────────────────────────────────────
    function makeCard(iconClass, title) {
      const card = document.createElement('div');
      card.className = 'hnp-card';
      const cardHeader = document.createElement('div');
      cardHeader.className = 'hnp-card-header';
      const icon = document.createElement('i');
      icon.className = 'fa ' + iconClass;
      const titleSpan = document.createElement('span');
      titleSpan.textContent = title;
      cardHeader.appendChild(icon);
      cardHeader.appendChild(titleSpan);
      card.appendChild(cardHeader);
      const body = document.createElement('div');
      body.className = 'hnp-card-body';
      card.appendChild(body);
      return { card, body };
    }

    function makeRow(labelText, control) {
      const row = document.createElement('div');
      row.className = 'hnp-row';
      const labelEl = document.createElement('span');
      labelEl.className = 'hnp-row-label';
      labelEl.textContent = labelText;
      row.appendChild(labelEl);
      row.appendChild(control);
      return row;
    }

    function makeToggle(id, checked = false) {
      const toggleLabel = document.createElement('label');
      toggleLabel.className = 'hnp-toggle';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.id = id;
      if (checked) input.checked = true;
      const slider = document.createElement('span');
      slider.className = 'hnp-toggle-slider';
      toggleLabel.appendChild(input);
      toggleLabel.appendChild(slider);
      return { label: toggleLabel, input };
    }

    function makeNumber(id, value, min = 16, max = 22) {
      const input = document.createElement('input');
      input.type = 'number';
      input.id = id;
      input.value = value;
      input.min = min;
      input.max = max;
      return input;
    }

    // ── Build panel with all content ───────────────────────────────────
    const panelDiv = document.createElement('div');
    panelDiv.className = 'wme-hnp-panel';

    // Script header
    const header = document.createElement('div');
    header.className = 'hnp-header';
    const headerLeft = document.createElement('div');
    headerLeft.className = 'hnp-header-left';
    const headerIcon = document.createElement('i');
    headerIcon.className = 'fa fa-location-arrow hnp-header-icon';
    const headerName = document.createElement('span');
    headerName.className = 'hnp-header-name';
    headerName.textContent = _SCRIPT_LONG_NAME;
    headerLeft.appendChild(headerIcon);
    headerLeft.appendChild(headerName);
    const headerVersion = document.createElement('span');
    headerVersion.className = 'hnp-header-version';
    headerVersion.textContent = `v${SCRIPT_VERSION}`;
    header.appendChild(headerLeft);
    header.appendChild(headerVersion);
    panelDiv.appendChild(header);

    // Settings card
    const settingsCard = makeCard('fa-cog', 'Settings');
    const zoomInput = makeNumber('hnNP_disableZoom', settings.disableBelowZoom);
    settingsCard.body.appendChild(makeRow('Min zoom level:', zoomInput));

    const zIndexSelect = document.createElement('select');
    zIndexSelect.id = 'hnNP_zIndexPosition';
    zIndexSelect.value = settings.zIndexPosition;
    const optionAbove = document.createElement('option');
    optionAbove.value = 'above';
    optionAbove.textContent = 'Above GIS Layers';
    const optionBelow = document.createElement('option');
    optionBelow.value = 'below';
    optionBelow.textContent = 'Below GIS Layers';
    const optionDisabled = document.createElement('option');
    optionDisabled.value = 'disabled';
    optionDisabled.textContent = 'Disabled';
    zIndexSelect.appendChild(optionAbove);
    zIndexSelect.appendChild(optionBelow);
    zIndexSelect.appendChild(optionDisabled);
    settingsCard.body.appendChild(makeRow('Z-index Position:', zIndexSelect));

    panelDiv.appendChild(settingsCard.card);

    // Marker styling card
    const markerCard = makeCard('fa-paint-brush', 'Marker Styling');
    const radiusControl = document.createElement('div');
    radiusControl.style.display = 'flex';
    radiusControl.style.alignItems = 'center';
    radiusControl.style.gap = '8px';
    radiusControl.style.padding = '5px 10px';

    const radiusLabel = document.createElement('span');
    radiusLabel.textContent = 'Size:';
    radiusLabel.style.fontSize = '12px';
    radiusLabel.style.minWidth = '60px';

    const radiusSlider = document.createElement('input');
    radiusSlider.type = 'range';
    radiusSlider.id = 'hnNP_markerRadius';
    radiusSlider.min = '8';
    radiusSlider.max = '24';
    radiusSlider.step = '1';
    radiusSlider.value = settings.markerPointRadius;
    radiusSlider.style.flex = '1';
    radiusSlider.style.cursor = 'pointer';

    const radiusValue = document.createElement('span');
    radiusValue.id = 'hnNP_radiusValue';
    radiusValue.textContent = settings.markerPointRadius;
    radiusValue.style.fontSize = '12px';
    radiusValue.style.minWidth = '20px';
    radiusValue.style.textAlign = 'right';

    radiusControl.appendChild(radiusLabel);
    radiusControl.appendChild(radiusSlider);
    radiusControl.appendChild(radiusValue);
    markerCard.body.appendChild(radiusControl);

    const fontControl = document.createElement('div');
    fontControl.style.display = 'flex';
    fontControl.style.alignItems = 'center';
    fontControl.style.gap = '8px';
    fontControl.style.padding = '5px 10px';

    const fontLabel = document.createElement('span');
    fontLabel.textContent = 'Font:';
    fontLabel.style.fontSize = '12px';
    fontLabel.style.minWidth = '60px';

    const fontSlider = document.createElement('input');
    fontSlider.type = 'range';
    fontSlider.id = 'hnNP_markerFont';
    fontSlider.min = '8';
    fontSlider.max = '16';
    fontSlider.step = '1';
    fontSlider.value = settings.markerFontSize;
    fontSlider.style.flex = '1';
    fontSlider.style.cursor = 'pointer';

    const fontValue = document.createElement('span');
    fontValue.id = 'hnNP_fontValue';
    fontValue.textContent = settings.markerFontSize + 'px';
    fontValue.style.fontSize = '12px';
    fontValue.style.minWidth = '28px';
    fontValue.style.textAlign = 'right';

    fontControl.appendChild(fontLabel);
    fontControl.appendChild(fontSlider);
    fontControl.appendChild(fontValue);
    markerCard.body.appendChild(fontControl);

    const opacityControl = document.createElement('div');
    opacityControl.style.display = 'flex';
    opacityControl.style.alignItems = 'center';
    opacityControl.style.gap = '8px';
    opacityControl.style.padding = '5px 10px';

    const opacityLabel = document.createElement('span');
    opacityLabel.textContent = 'Opacity:';
    opacityLabel.style.fontSize = '12px';
    opacityLabel.style.minWidth = '60px';

    const opacitySlider = document.createElement('input');
    opacitySlider.type = 'range';
    opacitySlider.id = 'hnNP_markerOpacity';
    opacitySlider.min = '0.1';
    opacitySlider.max = '1.0';
    opacitySlider.step = '0.1';
    opacitySlider.value = settings.markerFillOpacity;
    opacitySlider.style.flex = '1';
    opacitySlider.style.cursor = 'pointer';

    const opacityValue = document.createElement('span');
    opacityValue.id = 'hnNP_opacityValue';
    opacityValue.textContent = (settings.markerFillOpacity * 100).toFixed(0) + '%';
    opacityValue.style.fontSize = '12px';
    opacityValue.style.minWidth = '28px';
    opacityValue.style.textAlign = 'right';

    opacityControl.appendChild(opacityLabel);
    opacityControl.appendChild(opacitySlider);
    opacityControl.appendChild(opacityValue);
    markerCard.body.appendChild(opacityControl);

    panelDiv.appendChild(markerCard.card);

    // Nudge House Numbers card (only for users who pass the nudge permission check)
    if (canNudge(await sdk.State.getUserInfo())) {
      const nudgeCard = makeCard('fa-arrow-right', 'Nudge House Numbers');
      const nudgeDesc = document.createElement('p');
      nudgeDesc.textContent = 'Nudge yellow HNs on selected segment(s) to transition from untouched to touched.';
      nudgeDesc.style.fontSize = '12px';
      nudgeDesc.style.margin = '5px 10px';
      nudgeDesc.style.color = '#666';
      nudgeCard.body.appendChild(nudgeDesc);

      // Permission note
      const permNote = document.createElement('p');
      permNote.textContent = 'Available to: Country Managers, Area Managers (Level 5+), or Rank 6+ editors';
      permNote.style.fontSize = '10px';
      permNote.style.margin = '3px 10px';
      permNote.style.color = '#999';
      permNote.style.fontStyle = 'italic';
      nudgeCard.body.appendChild(permNote);

      const nudgeBtn = document.createElement('button');
      nudgeBtn.id = 'nudge-btn';
      nudgeBtn.textContent = 'Nudge Selected Segments';
      nudgeBtn.style.width = '100%';
      nudgeBtn.style.padding = '8px';
      nudgeBtn.style.margin = '5px 10px';
      nudgeBtn.style.backgroundColor = '#0066cc';
      nudgeBtn.style.color = '#fff';
      nudgeBtn.style.border = 'none';
      nudgeBtn.style.borderRadius = '4px';
      nudgeBtn.style.cursor = 'pointer';
      nudgeBtn.style.fontSize = '12px';
      nudgeBtn.style.fontWeight = 'bold';
      nudgeBtn.addEventListener('click', () => handleNudgeClick().catch((err) => logError('Nudge failed:', err)));
      nudgeCard.body.appendChild(nudgeBtn);

      panelDiv.appendChild(nudgeCard.card);
    }

    // Legend card
    const legendCard = makeCard('fa-eyedropper', 'Color Legend');
    const legendBody = legendCard.body;
    legendBody.className += ' hnp-legend';
    const legendData = [
      { color: '#cc0000', label: 'Forced (untouched)' },
      { color: '#ff8800', label: 'Forced (touched)' },
      { color: '#ffff00', label: 'Updated (untouched)' },
      { color: '#ffffff', label: 'Updated (touched)', borderColor: '#000000' },
      { color: RPP_COLOR, label: 'RPP NavPoint', borderColor: '#000000', isRect: true },
    ];
    legendData.forEach(({ color, label, borderColor, isRect }) => {
      const item = document.createElement('div');
      item.className = 'hnp-legend-item';
      const swatch = document.createElement('div');
      swatch.className = 'hnp-legend-color';
      swatch.style.backgroundColor = color;
      if (borderColor) swatch.style.borderColor = borderColor;
      if (isRect) swatch.style.width = '22px';
      const text = document.createElement('span');
      text.textContent = label;
      item.appendChild(swatch);
      item.appendChild(text);
      legendBody.appendChild(item);
    });
    panelDiv.appendChild(legendCard.card);

    // Render to tabPane (append style then panel)
    tabPane.appendChild(style);
    tabPane.appendChild(panelDiv);

    // ── Event listeners for settings ───────────────────────────────────
    zoomInput.addEventListener('change', safe(async (e) => {
      settings.disableBelowZoom = Math.min(22, Math.max(16, parseInt(e.target.value, 10)));
      e.target.value = settings.disableBelowZoom;
      await saveSettings();
    }));

    zIndexSelect.addEventListener('change', safe(async (e) => {
      settings.zIndexPosition = e.target.value;
      await saveSettings();
      if (e.target.value !== 'disabled') {
        await setZIndex();
      }
      logDebug(`Z-index position set to: ${e.target.value}`);
    }));

    // Marker radius slider
    radiusSlider.addEventListener('input', safe(async (e) => {
      const newRadius = parseInt(e.target.value, 10);
      settings.markerPointRadius = newRadius;
      radiusValue.textContent = newRadius;
      await sdk.Map.redrawLayer({ layerName: LAYER_HN_MARKERS });
      await sdk.Map.redrawLayer({ layerName: LAYER_RPP_MARKERS });
      logDebug(`Marker point radius: ${newRadius}`);
    }));

    radiusSlider.addEventListener('change', safe(async () => {
      await saveSettings();
    }));

    // Marker font size slider
    fontSlider.addEventListener('input', safe(async (e) => {
      const newSize = parseInt(e.target.value, 10);
      settings.markerFontSize = newSize;
      fontValue.textContent = newSize + 'px';
      await sdk.Map.redrawLayer({ layerName: LAYER_HN_MARKERS });
      await sdk.Map.redrawLayer({ layerName: LAYER_RPP_MARKERS });
      logDebug(`Marker font size: ${newSize}px`);
    }));

    fontSlider.addEventListener('change', safe(async () => {
      await saveSettings();
    }));

    // Marker fill opacity slider
    opacitySlider.addEventListener('input', safe(async (e) => {
      const newOpacity = parseFloat(e.target.value);
      settings.markerFillOpacity = newOpacity;
      opacityValue.textContent = (newOpacity * 100).toFixed(0) + '%';
      await sdk.Map.redrawLayer({ layerName: LAYER_HN_MARKERS });
      await sdk.Map.redrawLayer({ layerName: LAYER_RPP_MARKERS });
      logDebug(`Marker fill opacity: ${(newOpacity * 100).toFixed(0)}%`);
    }));

    opacitySlider.addEventListener('change', safe(async () => {
      await saveSettings();
    }));

    // Persist settings on page unload. Sync persist only: an async save cannot finish during unload.
    // Shortcut keys are captured at init, on each script shortcut, and on each save; a WME-side key change
    // made after the last capture is not saved until the next save.
    window.addEventListener('beforeunload', persistSettings, false);
  }

  // =====================================================================
  // UPDATE SYSTEM
  // =====================================================================
  /**
   * Displays the WazeWrap "script updated" notification banner when the script version changes.
   * Compares current version against the previously saved version in settings.
   */
  /** Display script update notification if version has changed. */
  async function showScriptInfoAlert() {
    if (SHOW_UPDATE_MESSAGE && SCRIPT_VERSION !== settings.lastVersion) {
      let releaseNotes = "<p>What's New:</p>";
      if (SCRIPT_VERSION_CHANGES.length > 0) {
        releaseNotes += '<ul>' + SCRIPT_VERSION_CHANGES.map((change) => `<li>${change}</li>`).join('') + '</ul>';
      } else {
        releaseNotes += '<ul><li>Nothing major.</li></ul>';
      }
      WazeWrap.Interface.ShowScriptUpdate(GM_info.script.name, SCRIPT_VERSION, releaseNotes, DOWNLOAD_URL);
      settings.lastVersion = SCRIPT_VERSION;
      await saveSettings();
    }
  }

  // =====================================================================
  // INITIALIZATION
  // =====================================================================

  /** Initialize the script: bootstrap SDK, load settings, create layers, setup UI/events/shortcuts, process initial segments. */
  async function initialize() {
    try {
      log(`Initializing v${SCRIPT_VERSION}`);

      // Get SDK using bootstrap() pattern (like WMEPIE)
      sdk = await bootstrap({
        mode: 'async',
        scriptName: _SCRIPT_LONG_NAME,
        scriptUpdateMonitor: {
          downloadUrl: DOWNLOAD_URL,
          scriptVersion: SCRIPT_VERSION,
        },
      });
      logDebug('SDK ready');

      // Load settings
      await loadSettings();
      logDebug('Settings loaded');

      // Create layers
      await createLayers();

      // Layers are created visible by default; sync them with saved checkbox state so hidden layers don't show fallback-styled features
      await sdk.Map.setLayerVisibility({ layerName: LAYER_HN_LINES, visibility: settings.hnLines });
      await sdk.Map.setLayerVisibility({ layerName: `${LAYER_HN_LINES}_colored`, visibility: settings.hnLines });
      await sdk.Map.setLayerVisibility({ layerName: LAYER_HN_MARKERS, visibility: settings.hnNumbers });
      await sdk.Map.setLayerVisibility({ layerName: LAYER_RPP_LINES, visibility: settings.rppLines });
      await sdk.Map.setLayerVisibility({ layerName: `${LAYER_RPP_LINES}_colored`, visibility: settings.rppLines });
      await sdk.Map.setLayerVisibility({ layerName: LAYER_RPP_MARKERS, visibility: settings.rppNumbers });

      // Setup UI (includes marker styling controls)
      await setupUI();

      // Setup event listeners
      await setupEventListeners();

      // Capture keys WME kept from the last session (user edits made in WME settings), then register, then capture what WME holds
      await captureShortcutKeys();
      await setupShortcuts();
      await captureShortcutKeys();

      //Check for Script Updates
      await showScriptInfoAlert();

      // Process initial segments and RPPs
      await processSegmentsWithHNs(); // Handles zoom check and segment fetching internally
      await processRPPs();

      const elapsed = Math.round(performance.now() - _LOAD_BEGIN_TIME);
      log(`Fully initialized in ${elapsed}ms`);
    } catch (error) {
      logError('Initialization failed:', error);
    }
  }

  // Start initialization
  await initialize();
})();
