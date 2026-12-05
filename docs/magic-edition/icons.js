/* Author fairy-tale SVG icons for Magic Edition preview (reusable set). */
(function (global) {
  'use strict';
  var INK = '#2b1a3f';
  function star(x, y, r, c) {
    return '<path transform="translate(' + x + ' ' + y + ') scale(' + (r || .28) + ')" d="M0-10L2.9-3.4 10-3.1 4.5 1.5 6.2 8.5 0 4.7-6.2 8.5-4.5 1.5-10-3.1-2.9-3.4Z" fill="' + (c || '#ffd86b') + '"/>';
  }
  function wrap(vb, body) {
    return '<svg viewBox="' + (vb || '0 0 48 48') + '" width="100%" height="100%" aria-hidden="true" focusable="false">' + body + '</svg>';
  }
  function shine(x, y) {
    return '<path d="M' + x + ' ' + y + ' q2 -3 5 -3.2" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".85"/>';
  }

  var I = {
    wallet: function () {
      return wrap(null,
        '<rect x="6" y="14" width="34" height="24" rx="6" fill="#7c5cff" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M10 14V12c0-3 3-5 8-5h10c5 0 8 2 8 5v2" fill="#9b7dff" stroke="' + INK + '" stroke-width="2"/>' +
        '<circle cx="32" cy="26" r="4" fill="#ffd86b" stroke="' + INK + '" stroke-width="1.6"/>' +
        shine(12, 20) + star(38, 12, .32));
    },
    history: function () {
      return wrap(null,
        '<rect x="10" y="8" width="28" height="34" rx="4" fill="#ede4ff" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M16 16h16M16 23h12M16 30h14" stroke="#7c5cff" stroke-width="2.2" stroke-linecap="round"/>' +
        star(36, 10, .3));
    },
    analysis: function () {
      return wrap(null,
        '<circle cx="24" cy="24" r="16" fill="none" stroke="#7c5cff" stroke-width="6" stroke-dasharray="28 72" stroke-linecap="round" transform="rotate(-90 24 24)"/>' +
        '<circle cx="24" cy="24" r="16" fill="none" stroke="#ff8fd2" stroke-width="6" stroke-dasharray="20 80" stroke-dashoffset="-28" stroke-linecap="round" transform="rotate(-90 24 24)"/>' +
        '<circle cx="24" cy="24" r="16" fill="none" stroke="#ffd86b" stroke-width="6" stroke-dasharray="14 86" stroke-dashoffset="-48" stroke-linecap="round" transform="rotate(-90 24 24)"/>' +
        '<circle cx="24" cy="24" r="9" fill="#211145" stroke="' + INK + '" stroke-width="1.5"/>' + star(38, 10, .28));
    },
    plan: function () {
      return wrap(null,
        '<rect x="9" y="10" width="30" height="30" rx="5" fill="#fff" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M9 18h30" stroke="' + INK + '" stroke-width="2"/>' +
        '<rect x="15" y="6" width="4" height="8" rx="2" fill="#7c5cff" stroke="' + INK + '" stroke-width="1.2"/>' +
        '<rect x="29" y="6" width="4" height="8" rx="2" fill="#7c5cff" stroke="' + INK + '" stroke-width="1.2"/>' +
        '<circle cx="18" cy="26" r="2.2" fill="#ff8fd2"/><circle cx="24" cy="26" r="2.2" fill="#7c5cff"/><circle cx="30" cy="32" r="2.2" fill="#ffd86b"/>' +
        star(38, 12, .28));
    },
    settings: function () {
      return wrap(null,
        '<circle cx="24" cy="24" r="8" fill="#c9b6f2" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M24 6v5M24 37v5M6 24h5M37 24h5M11 11l3.5 3.5M33.5 33.5L37 37M37 11l-3.5 3.5M11 37l3.5-3.5" stroke="#7c5cff" stroke-width="3" stroke-linecap="round"/>' +
        star(36, 10, .28));
    },
    cards: function () {
      return wrap(null,
        '<rect x="8" y="18" width="28" height="18" rx="4" fill="#5a3db8" stroke="' + INK + '" stroke-width="2" transform="rotate(-8 22 27)"/>' +
        '<rect x="12" y="12" width="28" height="18" rx="4" fill="#9b7dff" stroke="' + INK + '" stroke-width="2"/>' +
        '<rect x="16" y="18" width="10" height="6" rx="1.5" fill="#ffd86b"/>' + star(38, 12, .3));
    },
    piggy: function () {
      return wrap(null,
        '<path d="M14 16c0-6 6-10 14-8 6 1 10 6 10 12v8c0 4-4 8-12 8s-12-4-12-8v-4c-3 0-5-2-5-4s2-4 5-4z" fill="#b18cff" stroke="' + INK + '" stroke-width="2"/>' +
        '<circle cx="28" cy="22" r="2" fill="' + INK + '"/>' +
        '<circle cx="22" cy="28" r="3.5" fill="#ffd86b" stroke="' + INK + '" stroke-width="1.3"/>' +
        '<circle cx="30" cy="30" r="2.8" fill="#ffd86b" stroke="' + INK + '" stroke-width="1.2"/>' + star(36, 12, .3));
    },
    debts: function () {
      return wrap(null,
        '<path d="M12 10h20l4 6v24c0 2-2 4-4 4H12c-2 0-4-2-4-4V14c0-2 2-4 4-4z" fill="#f5e6c8" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M14 20h16M14 26h12M14 32h14" stroke="#7c5cff" stroke-width="1.8" stroke-linecap="round"/>' +
        '<path d="M34 8c4 2 6 8 2 14" fill="none" stroke="#5a3a1a" stroke-width="2" stroke-linecap="round"/>' + star(38, 30, .28));
    },
    income: function () {
      return wrap(null,
        '<circle cx="24" cy="24" r="14" fill="#ffd86b" stroke="' + INK + '" stroke-width="2"/>' +
        '<circle cx="24" cy="24" r="9" fill="none" stroke="#d89a1a" stroke-width="1.4"/>' +
        '<text x="24" y="28" text-anchor="middle" font-size="12" font-weight="800" fill="' + INK + '" font-family="sans-serif">₽</text>' +
        '<path d="M34 10v8M30 14h8" stroke="#6fe3b0" stroke-width="2.4" stroke-linecap="round"/>');
    },
    payments: function () {
      return wrap(null,
        '<rect x="10" y="12" width="28" height="26" rx="5" fill="#fff" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M16 20h16M16 26h10" stroke="#7c5cff" stroke-width="2" stroke-linecap="round"/>' +
        '<circle cx="34" cy="34" r="8" fill="#6fe3b0" stroke="' + INK + '" stroke-width="1.6"/>' +
        '<path d="M31 34l2 2 4-4" fill="none" stroke="' + INK + '" stroke-width="1.8" stroke-linecap="round"/>');
    },
    vacation: function () {
      return wrap(null,
        '<path d="M8 34c4-10 10-18 16-22 6 4 12 12 16 22Z" fill="#7ec8ff" stroke="' + INK + '" stroke-width="2"/>' +
        '<circle cx="24" cy="14" r="6" fill="#ffd86b" stroke="' + INK + '" stroke-width="1.6"/>' +
        '<path d="M10 34h28" stroke="#5dffb0" stroke-width="3" stroke-linecap="round"/>' + star(36, 10, .28));
    },
    budget: function () {
      return wrap(null,
        '<rect x="8" y="10" width="32" height="28" rx="5" fill="#211145" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M14 30V20M22 30V16M30 30V22" stroke="#b18cff" stroke-width="4" stroke-linecap="round"/>' +
        star(36, 12, .28, '#ffd86b'));
    },
    food: function () {
      return wrap(null,
        '<path d="M14 16h20l2 22H12Z" fill="#c4a574" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M16 16c0-6 4-10 8-10s8 4 8 10" fill="#e8d5b5" stroke="' + INK + '" stroke-width="2"/>' +
        '<ellipse cx="24" cy="12" rx="5" ry="3" fill="#e85d4c" stroke="' + INK + '" stroke-width="1.3"/>' +
        '<path d="M20 22l8-2" stroke="#f5c542" stroke-width="2" stroke-linecap="round"/>' + star(36, 14, .26));
    },
    cafe: function () {
      return wrap(null,
        '<path d="M12 18h20v12c0 5-4 8-10 8s-10-3-10-8Z" fill="#fff" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M32 20h4c3 0 5 2 5 5s-2 5-5 5h-4" fill="none" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M18 12c0-4 3-6 3-2M24 10c0-4 3-6 3-2" fill="none" stroke="#c9b6f2" stroke-width="2" stroke-linecap="round"/>' +
        star(36, 12, .26));
    },
    beauty: function () {
      return wrap(null,
        '<rect x="18" y="8" width="12" height="28" rx="4" fill="#ff8fd2" stroke="' + INK + '" stroke-width="2"/>' +
        '<rect x="16" y="28" width="16" height="10" rx="3" fill="#b18cff" stroke="' + INK + '" stroke-width="2"/>' +
        '<circle cx="24" cy="18" r="3" fill="#fff" opacity=".7"/>' + star(36, 12, .28));
    },
    transport: function () {
      return wrap(null,
        '<rect x="6" y="18" width="36" height="14" rx="5" fill="#7ec8ff" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M12 18l4-8h12l4 8" fill="#b18cff" stroke="' + INK + '" stroke-width="2"/>' +
        '<circle cx="14" cy="34" r="4" fill="#2b1a3f"/><circle cx="34" cy="34" r="4" fill="#2b1a3f"/>' + star(38, 10, .26));
    },
    deposit: function () {
      return wrap(null,
        '<circle cx="24" cy="28" r="10" fill="#ffd86b" stroke="' + INK + '" stroke-width="2"/>' +
        '<circle cx="18" cy="22" r="8" fill="#f5c542" stroke="' + INK + '" stroke-width="1.6"/>' +
        '<path d="M24 8v10M20 12h8" stroke="#6fe3b0" stroke-width="2.4" stroke-linecap="round"/>');
    },
    withdraw: function () {
      return wrap(null,
        '<circle cx="24" cy="26" r="10" fill="#ffd86b" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M24 38V18M20 22l4-4 4 4" stroke="#ff8fa3" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>');
    },
    transfer: function () {
      return wrap(null,
        '<path d="M12 18h20l-4-4M36 30H16l4 4" fill="none" stroke="#7c5cff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
        star(24, 24, .3));
    },
    money: function () {
      return wrap(null,
        '<path d="M14 28c0-8 6-14 14-12 5 1 10 6 10 12v2c0 3-3 6-10 6s-14-3-14-6z" fill="#7c5cff" stroke="' + INK + '" stroke-width="2"/>' +
        '<circle cx="20" cy="30" r="3.5" fill="#ffd86b" stroke="' + INK + '" stroke-width="1.2"/>' +
        '<circle cx="28" cy="32" r="3" fill="#ffd86b" stroke="' + INK + '" stroke-width="1.2"/>' +
        '<circle cx="34" cy="28" r="2.6" fill="#ffd86b" stroke="' + INK + '" stroke-width="1.1"/>' + star(34, 14, .3));
    },
    calendar: function () { return I.plan(); },
    tags: function () {
      return wrap(null,
        '<path d="M8 18l12-10h10l8 8v10L26 38H14Z" fill="#ff8fd2" stroke="' + INK + '" stroke-width="2"/>' +
        '<circle cx="28" cy="16" r="2.5" fill="#fff"/><path d="M18 28l8-8" stroke="#fff" stroke-width="2"/>' +
        '<circle cx="14" cy="34" r="6" fill="#7ec8ff" stroke="' + INK + '" stroke-width="1.5"/>' +
        '<circle cx="36" cy="30" r="5" fill="#ffd86b" stroke="' + INK + '" stroke-width="1.4"/>');
    },
    bell: function () {
      return wrap(null,
        '<path d="M24 8c6 0 10 5 10 12v6l4 6H10l4-6v-6c0-7 4-12 10-12z" fill="#ffd86b" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M20 38c1.5 3 6.5 3 8 0" stroke="' + INK + '" stroke-width="2" fill="none"/>' +
        '<rect x="28" y="10" width="12" height="10" rx="3" fill="#ff8fd2" stroke="' + INK + '" stroke-width="1.4"/>');
    },
    appearance: function () {
      return wrap(null,
        '<path d="M14 34c8-16 12-22 20-26-2 10-4 18-8 26Z" fill="#7c5cff" stroke="' + INK + '" stroke-width="2"/>' +
        '<circle cx="30" cy="12" r="5" fill="#ffd86b" stroke="' + INK + '" stroke-width="1.5"/>' +
        '<path d="M8 20c4-2 8 2 6 6M10 28c3-1 5 2 4 4" stroke="#ff8fd2" stroke-width="2.2" stroke-linecap="round"/>');
    },
    sync: function () {
      return wrap(null,
        '<ellipse cx="24" cy="26" rx="16" ry="10" fill="#c9b6f2" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M16 24a8 8 0 0 1 14-2M32 28a8 8 0 0 1-14 2" fill="none" stroke="#5dffb0" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M30 18l2 4 4-1M18 30l-2-4-4 1" fill="none" stroke="#5dffb0" stroke-width="2" stroke-linecap="round"/>');
    },
    importExport: function () {
      return wrap(null,
        '<path d="M12 10h18l6 8v20c0 2-2 4-4 4H12c-2 0-4-2-4-4V14c0-2 2-4 4-4z" fill="#f5e6c8" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M20 22v12M16 26l4-4 4 4" stroke="#5dffb0" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path d="M30 34V22M26 30l4 4 4-4" stroke="#7c5cff" stroke-width="2.2" stroke-linecap="round"/>');
    },
    help: function () {
      return wrap(null,
        '<path d="M12 12h20v26l-10-5-10 5Z" fill="#7c5cff" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M16 12h12v18l-6-3-6 3Z" fill="#ede4ff"/>' +
        '<text x="24" y="26" text-anchor="middle" font-size="14" font-weight="800" fill="' + INK + '" font-family="sans-serif">?</text>');
    },
    about: function () {
      return wrap(null,
        '<path d="M18 10c8-2 16 4 14 14-1 6-6 10-8 16H20c-2-6-7-10-8-16-2-10 6-16 6-14z" fill="#b18cff" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M20 14c4 0 8 3 7 8" fill="none" stroke="#fff" stroke-width="1.6" opacity=".7"/>' +
        star(24, 24, .4, '#ffd86b'));
    },
    erase: function () {
      return wrap(null,
        '<path d="M16 16h16l-2 24H18Z" fill="#ff8fa3" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M14 16h20M20 16V12h8v4" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/>' +
        star(36, 12, .28, '#ffd86b'));
    },
    crystal: function () {
      return wrap(null,
        '<path d="M24 6L36 22L24 42L12 22Z" fill="#b18cff" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M24 6L30 18L24 24L18 16Z" fill="#e0d0ff"/>' + star(36, 12, .28));
    },
    prediction: function () {
      return wrap(null,
        '<circle cx="24" cy="26" r="14" fill="#9b7dff" stroke="' + INK + '" stroke-width="2"/>' +
        '<circle cx="24" cy="26" r="9" fill="#c9b6f2" opacity=".7"/>' +
        '<path d="M24 8v4M16 12l2 3M32 12l-2 3" stroke="#ffd86b" stroke-width="2" stroke-linecap="round"/>' +
        star(34, 20, .28));
    },
    add: function () {
      return wrap(null,
        '<circle cx="24" cy="24" r="16" fill="#7c5cff" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M24 14v20M14 24h20" stroke="#ffd86b" stroke-width="3.2" stroke-linecap="round"/>');
    },
    filters: function () {
      return wrap(null,
        '<path d="M10 14h28L28 26v10l-8 4V26Z" fill="#b18cff" stroke="' + INK + '" stroke-width="2"/>' +
        star(36, 12, .26));
    },
    search: function () {
      return wrap(null,
        '<circle cx="22" cy="22" r="10" fill="none" stroke="#c9b6f2" stroke-width="2.6"/>' +
        '<path d="M30 30l8 8" stroke="#c9b6f2" stroke-width="2.6" stroke-linecap="round"/>' + star(34, 12, .24));
    }
  };

  function icon(name) {
    var f = I[name];
    return f ? f() : wrap(null, '<circle cx="24" cy="24" r="14" fill="#3d2670"/>');
  }
  function slot(name, cls) {
    return '<span class="mico' + (cls ? ' ' + cls : '') + '" data-ico="' + name + '">' + icon(name) + '</span>';
  }

  global.MagicIcons = { icon: icon, slot: slot, names: Object.keys(I) };
})(typeof window !== 'undefined' ? window : globalThis);
