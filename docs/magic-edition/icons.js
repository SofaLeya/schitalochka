/* Magic Edition icons — WebP from art/, SVG only for filters/search. */
(function (global) {
  'use strict';
  var BASE = (function () {
    try {
      var s = document.currentScript && document.currentScript.src;
      if (s) return s.replace(/[^/]*$/, '') + 'art/';
    } catch (e) {}
    return 'art/';
  })();
  if (global.MAGIC_ART_BASE) BASE = global.MAGIC_ART_BASE;

  var ALIAS = { calendar: 'plan' };
  var KEEP_SVG = { filters: 1, search: 1 };

  function svgFilters() {
    return '<svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true"><path d="M10 14h28L28 26v10l-8 4V26Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg>';
  }
  function svgSearch() {
    return '<svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true"><circle cx="22" cy="22" r="10" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M30 30l8 8" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
  }

  function resolve(name) {
    return ALIAS[name] || name;
  }

  function icon(name) {
    var n = resolve(name);
    if (KEEP_SVG[n] || KEEP_SVG[name]) {
      if (name === 'search' || n === 'search') return svgSearch();
      return svgFilters();
    }
    var key = 'icons/' + n + '.webp';
    var src = (global.MAGIC_ART_URIS && global.MAGIC_ART_URIS[key]) || (BASE + key);
    return '<img class="art-ico" src="' + src + '" alt="" width="128" height="128" decoding="async">';
  }

  function slot(name, cls) {
    return '<span class="mico' + (cls ? ' ' + cls : '') + '" data-ico="' + name + '">' + icon(name) + '</span>';
  }

  var NAMES = ['home','wallet','history','analysis','plan','calendar','piggy','debts','income','payments','vacation','prediction','settings','add','expense','incomeBag','transfer','deposit','withdraw','tags','cards','accounts','money','budget','bell','appearance','sync','backup','import','export','importExport','help','about','erase','food','cafe','beauty','transport','health','housing','household','furniture','pets','sport','gift','travel','crystal','chest','chestMoon','chestHair','chestBeauty','chestFund','filters','search'];

  global.MagicIcons = { icon: icon, slot: slot, names: NAMES, BASE: BASE, setBase: function (b) { BASE = b; global.MAGIC_ART_BASE = b; } };
})(typeof window !== 'undefined' ? window : globalThis);
