/* New Magic Edition backgrounds — WebP art, no characters. Old BGS stay in monster-runtime. */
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

  var IDS = [
    { id: 'kingdom', name: 'Сказочное королевство' },
    { id: 'wizard', name: 'Лавка волшебника' },
    { id: 'starvalley', name: 'Звёздная долина' },
    { id: 'forest', name: 'Зачарованный лес' },
    { id: 'clouddream', name: 'Облачные сны' },
    { id: 'crystal', name: 'Хрустальная пещера' }
  ];

  function src(id) {
    var key = 'backgrounds/' + id + '.webp';
    return (global.MAGIC_ART_URIS && global.MAGIC_ART_URIS[key]) || (BASE + key);
  }

  function svg(sc) {
    if (!IDS.some(function (x) { return x.id === sc; })) return '';
    return '<img class="mbg" alt="" src="' + src(sc) + '" decoding="async" style="width:100%;height:100%;object-fit:cover;object-position:center;display:block">';
  }

  function thumb(sc) { return svg(sc); }

  global.MagicBgs = {
    IDS: IDS,
    svg: svg,
    thumb: thumb,
    ids: IDS.map(function (x) { return x.id; }),
    src: src,
    setBase: function (b) { BASE = b; global.MAGIC_ART_BASE = b; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
