/* New Magic Edition backgrounds — no characters, layered separately from pets. */
(function (global) {
  'use strict';
  var IDS = [
    { id: 'kingdom', name: 'Сказочное королевство' },
    { id: 'wizard', name: 'Лавка волшебника' },
    { id: 'starvalley', name: 'Звёздная долина' },
    { id: 'forest', name: 'Зачарованный лес' },
    { id: 'clouddream', name: 'Облачные сны' },
    { id: 'crystal', name: 'Хрустальная пещера' }
  ];

  function star(x, y, r, c, o) {
    return '<path transform="translate(' + x + ' ' + y + ') scale(' + r + ')" d="M0-10L2.9-3.4 10-3.1 4.5 1.5 6.2 8.5 0 4.7-6.2 8.5-4.5 1.5-10-3.1-2.9-3.4Z" fill="' + c + '" opacity="' + (o == null ? 1 : o) + '"/>';
  }
  function cloud(x, y, k, c, o) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')" fill="' + c + '" opacity="' + (o == null ? .9 : o) + '"><circle cx="0" cy="0" r="12"/><circle cx="14" cy="-6" r="15"/><circle cx="30" cy="0" r="12"/><rect x="-2" y="0" width="34" height="12" rx="6"/></g>';
  }
  function crystal(x, y, s, rot, c1, c2) {
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + s + ')">' +
      '<path d="M0-28L14 4L0 28L-14 4Z" fill="' + c1 + '" stroke="#2b1a3f" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="M0-28L8-6L0 4L-6-4Z" fill="' + c2 + '" opacity=".85"/>' +
      '<path d="M-4-10L2-18" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".55"/>' +
      '</g>';
  }

  function svg(sc) {
    var h = '', G;
    function wrap(inner) {
      return '<svg class="mbg" viewBox="0 -20 300 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' + inner + '</svg>';
    }
    if (sc === 'kingdom') {
      G = ['#14082e', '#3a1d6e'];
      h += '<defs><linearGradient id="mb-kingdom" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + G[0] + '"/><stop offset="1" stop-color="' + G[1] + '"/></linearGradient></defs>';
      h += '<rect y="-30" width="300" height="230" fill="url(#mb-kingdom)"/>';
      [[40, 28, 1.2], [90, 50, 1], [150, 22, 1.4], [210, 44, 1.1], [260, 30, 1.3]].forEach(function (p) { h += star(p[0], p[1], p[2] * .35, '#ffd86b', .9); });
      h += '<circle cx="236" cy="42" r="18" fill="#fff3b0"/><circle cx="244" cy="40" r="14" fill="#14082e"/>';
      h += cloud(18, 128, 1.3, '#7b5bb8', .55) + cloud(170, 140, 1.5, '#8d6cc7', .5);
      h += '<g transform="translate(150 96)" fill="#2a1450" stroke="#4a2d7a" stroke-width="1.5">' +
        '<path d="M-42 48V10L0-28L42 10V48Z"/><path d="M-18 48V22H18V48" fill="#3b1d68"/>' +
        '<rect x="-8" y="-4" width="8" height="14" fill="#f2c14e"/><rect x="6" y="4" width="8" height="10" fill="#f2c14e"/>' +
        '<path d="M-52 10H-34V-6H-52ZM34 10H52V-6H34Z" fill="#3b1d68"/></g>';
      return wrap(h);
    }
    if (sc === 'wizard') {
      G = ['#1a0f2e', '#0d2a28'];
      h += '<defs><linearGradient id="mb-wizard" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + G[0] + '"/><stop offset="1" stop-color="' + G[1] + '"/></linearGradient></defs>';
      h += '<rect y="-30" width="300" height="230" fill="url(#mb-wizard)"/>';
      h += '<rect x="20" y="20" width="260" height="140" rx="8" fill="#241438" stroke="#4a3568" stroke-width="2"/>';
      [[55, 70, '#5dffb0'], [95, 70, '#7ec8ff'], [135, 70, '#ff8fd2'], [175, 70, '#ffe06b'], [215, 70, '#b18cff'], [255, 70, '#6fe3b0']].forEach(function (p) {
        h += '<rect x="' + (p[0] - 14) + '" y="48" width="28" height="44" rx="4" fill="#1a1028" stroke="#5a4578" stroke-width="1.4"/>';
        h += '<path d="M' + (p[0] - 10) + ' 78 Q' + p[0] + ' 52 ' + (p[0] + 10) + ' 78Z" fill="' + p[2] + '" opacity=".85"/>';
        h += '<circle cx="' + p[0] + '" cy="58" r="3" fill="#fff" opacity=".7"/>';
      });
      h += star(40, 36, .4, '#ffd86b', .85) + star(270, 40, .35, '#ffe9a0', .7);
      h += '<circle cx="70" cy="120" r="3" fill="#5dffb0" opacity=".8"/><circle cx="180" cy="110" r="2.5" fill="#7ec8ff" opacity=".8"/><circle cx="240" cy="126" r="3.2" fill="#ff8fd2" opacity=".75"/>';
      return wrap(h);
    }
    if (sc === 'starvalley') {
      G = ['#07041a', '#1a0b3a'];
      h += '<defs><linearGradient id="mb-starvalley" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + G[0] + '"/><stop offset="1" stop-color="' + G[1] + '"/></linearGradient>' +
        '<radialGradient id="mb-neb" cx=".5" cy=".4" r=".6"><stop offset="0" stop-color="#6d3df0" stop-opacity=".45"/><stop offset="1" stop-color="#07041a" stop-opacity="0"/></radialGradient></defs>';
      h += '<rect y="-30" width="300" height="230" fill="url(#mb-starvalley)"/><ellipse cx="150" cy="70" rx="110" ry="60" fill="url(#mb-neb)"/>';
      [[22, 30], [50, 70], [80, 24], [110, 88], [140, 36], [170, 64], [200, 20], [230, 78], [260, 42], [280, 100], [40, 120], [190, 120]].forEach(function (p, i) {
        h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (1 + (i % 3) * .4) + '" fill="#fff" opacity=".9"/>';
      });
      h += star(100, 50, .5, '#ffd86b', .9) + star(220, 58, .4, '#c9b6f2', .85);
      h += '<path d="M40 40L70 55L95 30L120 60" fill="none" stroke="#b18cff" stroke-width="1.2" opacity=".55"/>';
      h += '<g transform="translate(230 130)"><ellipse cx="0" cy="0" rx="28" ry="7" fill="none" stroke="#f6d7a8" stroke-width="2.5" opacity=".7" transform="rotate(-18)"/><circle cx="0" cy="0" r="14" fill="#c2410c"/><circle cx="-4" cy="-3" r="4" fill="#ffb86b" opacity=".5"/></g>';
      return wrap(h);
    }
    if (sc === 'forest') {
      G = ['#0f1a18', '#1a3a2e'];
      h += '<defs><linearGradient id="mb-forest" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + G[0] + '"/><stop offset="1" stop-color="' + G[1] + '"/></linearGradient></defs>';
      h += '<rect y="-30" width="300" height="230" fill="url(#mb-forest)"/>';
      function mush(x, y, s, cap) {
        return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
          '<rect x="-5" y="0" width="10" height="22" rx="3" fill="#e8d5b5" stroke="#2b1a3f" stroke-width="1.4"/>' +
          '<ellipse cx="0" cy="0" rx="18" ry="12" fill="' + cap + '" stroke="#2b1a3f" stroke-width="1.6"/>' +
          '<circle cx="-6" cy="-2" r="2.2" fill="#fff" opacity=".55"/><circle cx="4" cy="2" r="1.6" fill="#fff" opacity=".4"/>' +
          '</g>';
      }
      h += mush(60, 120, 1.2, '#c45dff') + mush(120, 130, .9, '#ff6bb5') + mush(200, 118, 1.4, '#7c5cff') + mush(250, 135, .75, '#5dffb0');
      [[70, 50], [140, 40], [190, 60], [240, 48], [100, 80], [160, 90]].forEach(function (p, i) {
        h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (1.5 + (i % 2)) + '" fill="#ffe06b" opacity="' + (.45 + (i % 3) * .15) + '"/>';
      });
      h += '<path d="M0 160 Q80 140 150 155 T300 150 V190 H0Z" fill="#143028" opacity=".85"/>';
      return wrap(h);
    }
    if (sc === 'clouddream') {
      G = ['#2a1548', '#6b3a8c'];
      h += '<defs><linearGradient id="mb-cloud" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + G[0] + '"/><stop offset="1" stop-color="#f0b8d8"/></linearGradient></defs>';
      h += '<rect y="-30" width="300" height="230" fill="url(#mb-cloud)"/>';
      h += cloud(20, 40, 1.4, '#e8c4f0', .7) + cloud(140, 28, 1.6, '#f5d0e8', .65) + cloud(80, 100, 1.8, '#d4b0f0', .55) + cloud(200, 110, 1.5, '#f0c8e0', .6);
      h += star(70, 70, .55, '#ffd86b', .95) + star(180, 80, .45, '#ffe9a0', .9) + star(250, 50, .4, '#ffd86b', .85) + star(120, 130, .35, '#fff', .7);
      return wrap(h);
    }
    if (sc === 'crystal') {
      G = ['#12081f', '#1e1240'];
      h += '<defs><linearGradient id="mb-crystal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + G[0] + '"/><stop offset="1" stop-color="' + G[1] + '"/></linearGradient></defs>';
      h += '<rect y="-30" width="300" height="230" fill="url(#mb-crystal)"/>';
      h += crystal(50, 100, 1.1, -12, '#7ec8ff', '#c9ecff');
      h += crystal(100, 120, .9, 8, '#ff8fd2', '#ffd0ea');
      h += crystal(160, 90, 1.3, -4, '#b18cff', '#e0d0ff');
      h += crystal(220, 115, 1, 14, '#5dffb0', '#c9ffe8');
      h += crystal(270, 95, .85, -18, '#ffe06b', '#fff3b0');
      h += star(80, 40, .4, '#fff', .8) + star(200, 36, .35, '#ffd86b', .85);
      return wrap(h);
    }
    return '';
  }

  function thumb(sc) {
    return svg(sc).replace('class="mbg"', 'class="mbg thumb"');
  }

  global.MagicBgs = { IDS: IDS, svg: svg, thumb: thumb, ids: IDS.map(function (x) { return x.id; }) };
})(typeof window !== 'undefined' ? window : globalThis);
