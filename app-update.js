/* Версии сайта и Android-оболочки выпускаются независимо. */
const AppUpdate = (() => {
  const buildMeta = 'meta[name="app-build"]';
  const build = document.querySelector(buildMeta).content;
  const isBuild = value => /^[0-9a-f]{7,40}$/.test(value);
  const rustoreUrl = 'https://www.rustore.ru/catalog/app/io.github.sofaleya.schitalochka';
  const releaseUrl = 'https://api.github.com/repos/sofaleya/schitalochka/releases/tags/apk';
  const apkUrl = 'https://github.com/SofaLeya/schitalochka/releases/download/apk/schitalochka.apk';
  const connectionError = 'Не удалось проверить обновление. Проверь подключение и попробуй снова.';
  const installError = 'Ой, магия споткнулась!';
  const magicPhrases = ['Колдую над обновлением…', 'Собираю искорки…', 'Взбалтываю магию…', 'Монстрик шуршит заклинаниями…'];
  let magicIndex = 0, magicTimer = null;
  function paintMagicPhrase() {
    const phrase = document.querySelector('#app-update-notice .update-magic-phrase');
    if (phrase) phrase.textContent = magicPhrases[magicIndex];
  }
  function stopMagic() {
    if (magicTimer !== null) clearInterval(magicTimer);
    magicTimer = null;
  }
  function startMagic() {
    stopMagic();
    magicIndex = 0;
    paintMagicPhrase();
    magicTimer = setInterval(() => {
      if (!state.installing) { stopMagic(); return; }
      magicIndex = (magicIndex + 1) % magicPhrases.length;
      paintMagicPhrase();
    }, 4000);
  }
  const state = { web: null, android: null, checking: false, installing: false, installMessage: '' };

  function installedAndroid() {
    const bridge = window.AndroidApp;
    if (bridge) {
      let code = 0, name = '', source = 'unknown';
      try { code = Number(bridge.versionCode()) || 0; } catch (_) {}
      try { name = String(bridge.versionName() || ''); } catch (_) {}
      try { source = bridge.updateSource(); } catch (_) {}
      return { bridge, code, name, source };
    }
    // У старой оболочки PWABuilder нет JS-моста, а данные находятся в браузере.
    try {
      if (/^android-app:\/\/io\.github\.sofaleya\.schitalochka(?:\/|$)/.test(document.referrer)) {
        sessionStorage.setItem('sch-twa', '1');
      }
      if (sessionStorage.getItem('sch-twa') === '1') return { code: 0, source: 'twa' };
    } catch (_) {}
    return null;
  }
  const android = installedAndroid();
  const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
  const displayBuild = value => value.slice(0, 7);
  const canUseWorker = () => window.isSecureContext && 'serviceWorker' in navigator;
  const busy = () => state.checking || state.installing;
  const storeLink = `<a class="btn ghost sm" href="${rustoreUrl}">Открыть RuStore</a>`;

  function androidVersion() {
    const code = `сборка ${android.code}`;
    return android.name ? `${escape(android.name)} (${code})` : code;
  }

  function statusHtml() {
    if (navigator.onLine === false && !state.installing) return `<p class="fine">${connectionError}</p>`;
    if (state.installing || state.checking) {
      return `<p class="fine">${state.installing ? (state.installMessage || 'Загружаю обновление…') : 'Проверяю обновления…'}</p>`;
    }
    const results = [state.web, state.android].filter(Boolean);
    const messages = results.filter(result => !result.current).map(result => result.message);
    if (!messages.length && results.some(result => result.current)) messages.push('Установлена последняя версия.');
    return [...new Set(messages)].map(message => `<p class="fine">${message}</p>`).join('');
  }

  function androidUpdateLink(label) {
    const url = android.source === 'rustore' ? rustoreUrl : apkUrl;
    return `<a class="btn sm" href="${url}">${label}</a>`;
  }

  function actionsHtml() {
    const webAction = state.web?.version && !state.installing
      ? '<button type="button" class="btn sm" data-a="installWebUpdate">Обновить</button>' : '';
    const androidAction = state.android?.version ? androidUpdateLink('Скачать обновление') : '';
    const offerStore = android?.bridge && (android.source === 'unknown' ||
      (android.source === 'rustore' && state.android?.error));
    const buttons = webAction + androidAction + (offerStore ? storeLink : '');
    return (buttons ? `<div class="btns about-actions">${buttons}</div>` : '') +
      (androidAction ? '<p class="fine">Установи обновление поверх текущей версии, чтобы сохранить данные.</p>' : '');
  }

  function markup() {
    if (android?.source === 'acceptance') {
      return '<p class="fine">Изолированная тестовая сборка Android. Обновления из магазинов отключены.</p>';
    }
    const details = (isBuild(build) ? `<p class="fine">Веб-сборка ${displayBuild(build)}</p>` : '') +
      (android?.code ? `<p class="fine">Android · ${androidVersion()}</p>` : '');
    return `<button type="button" class="btn ghost sm" data-a="checkAppUpdate"${busy() ? ' disabled' : ''}>Проверить обновления</button>` +
      `<div id="app-update-status" role="status">${statusHtml()}</div>` +
      `<div id="app-update-actions" class="f" style="gap:8px">${actionsHtml()}</div>` +
      (details ? `<details><summary>Технические сведения</summary>${details}</details>` : '');
  }

  function renderNotice() {
    const notice = document.getElementById('app-update-notice');
    if (!notice) return;
    const native = !!state.android?.version && !state.installing;
    const web = !!state.web?.version || state.installing;
    notice.hidden = (navigator.onLine === false && !state.installing && !state.web?.error) || (!native && !web);
    if (notice.hidden) return;
    let message = native ? state.android.message : 'Доступно обновление';
    if (state.installing) message = state.installMessage || 'Загружаю обновление…';
    else if (!native && state.web.error) message = navigator.onLine === false ? 'Нет подключения. Попробуем ещё раз?' : state.web.message;
    const status = notice.querySelector('[role="status"]');
    if (status.textContent !== message) status.textContent = message;
    notice.querySelector('.update-magic')?.toggleAttribute('hidden', !state.installing);
    notice.classList.toggle('is-installing', state.installing);
    notice.classList.toggle('has-install-detail', state.installing && message !== 'Загружаю обновление…');
    notice.querySelector('.update-magic-phrase')?.toggleAttribute('hidden', !state.installing);
    notice.querySelector('.update-orbit')?.toggleAttribute('hidden', !state.installing);
    notice.querySelector('.update-loader').toggleAttribute('hidden', !state.installing);
    notice.querySelector('.update-notice-action').innerHTML = native ? androidUpdateLink('Скачать обновление') :
      '<button class="btn sm" type="button" data-a="installWebUpdate"' + (busy() ? ' disabled' : '') + '>Обновить</button>';
  }

  function render() {
    renderNotice();
    const status = document.getElementById('app-update-status');
    if (!status) return;
    document.querySelector('[data-a="checkAppUpdate"]').disabled = busy();
    status.innerHTML = statusHtml();
    document.getElementById('app-update-actions').innerHTML = actionsHtml();
  }

  function timed(begin, milliseconds = 12000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Update timeout')), milliseconds);
      Promise.resolve().then(begin).then(resolve, reject).finally(() => clearTimeout(timer));
    });
  }

  async function fetchFresh(url, read) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error('Update request failed');
      return await read(response);
    } finally {
      clearTimeout(timer);
    }
  }

  async function checkWeb() {
    const latest = (await fetchFresh(`version.txt?t=${Date.now()}`, response => response.text())).trim();
    if (!isBuild(latest) || !isBuild(build)) throw new Error('Invalid web build');
    if (latest === build) return { current: true };
    return { version: latest, message: 'Доступно обновление.' };
  }

  let storeRequest = Date.now();
  function checkStore() {
    const id = ++storeRequest;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(-1), 12000);
      function finish(code) {
        clearTimeout(timer);
        window.removeEventListener('sch-rustore-update', receive);
        if (Number.isSafeInteger(code) && code >= 0) resolve(code);
        else reject(new Error('RuStore update request failed'));
      }
      function receive(event) {
        if (event.detail?.id === id) finish(event.detail.code);
      }
      window.addEventListener('sch-rustore-update', receive);
      try { android.bridge.checkRuStoreUpdate(id); } catch (_) { finish(-1); }
    });
  }

  async function checkAndroid() {
    if (android.source === 'rustore') {
      const latest = await checkStore();
      return latest > android.code
        ? { version: latest, message: 'Доступно обновление в RuStore.' }
        : { current: true };
    }
    const release = await fetchFresh(releaseUrl, response => response.json());
    const latest = Number(String(release.body || '').match(/Сборка №(\d+)/)?.[1]);
    if (!Number.isSafeInteger(latest) || latest < 1 || release.draft || release.prerelease ||
        !release.assets?.some(asset => asset.name === 'schitalochka.apk' && asset.state === 'uploaded')) {
      throw new Error('Invalid APK release');
    }
    if (latest > android.code) return { version: latest, message: 'Доступно обновление Android.' };
    return { current: true };
  }

  const checkInterval = 60 * 1000;
  let lastCheck = -Infinity;
  async function check() {
    if (busy() || android?.source === 'acceptance') return;
    if (navigator.onLine !== false) lastCheck = Date.now();
    state.checking = true;
    render();
    async function checkChannel(load) {
      try {
        if (navigator.onLine === false) throw new Error('Offline');
        return await load();
      } catch (_) {
        return { message: connectionError, error: true };
      }
    }
    [state.web, state.android] = await Promise.all([
      checkChannel(checkWeb),
      android?.code ? checkChannel(checkAndroid) : null,
    ]);
    state.checking = false;
    render();
  }

  let registration;
  function registerWorker() {
    if (!registration) {
      registration = navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(error => {
        registration = null;
        throw error;
      });
    }
    return registration;
  }

  function start() {
    if (canUseWorker()) window.addEventListener('load', () => registerWorker().catch(() => {}), { once: true });
    if (!isBuild(build) || android?.source === 'acceptance') return;
    function checkOnReturn() {
      if (!document.hidden && navigator.onLine !== false && Date.now() - lastCheck >= checkInterval) check();
    }
    document.getElementById('app-update-notice')?.addEventListener('click', event => {
      if (event.target.closest('a') && draftOpen()) event.preventDefault();
    });
    window.addEventListener('offline', render);
    window.addEventListener('online', () => {
      render();
      checkOnReturn();
    });
    document.addEventListener('visibilitychange', checkOnReturn);
    window.addEventListener('focus', checkOnReturn);
    window.addEventListener('pageshow', checkOnReturn);
    checkOnReturn();
  }

  function waitFor(target, event, read, start = () => {}, milliseconds = 20000, watchWorker = null) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error('Service worker timeout')), milliseconds);
      function finish(error) {
        clearTimeout(timer);
        target.removeEventListener(event, check);
        watchWorker?.removeEventListener('statechange', check);
        if (error) reject(error);
        else resolve();
      }
      function check() {
        try { if (read()) finish(); } catch (error) { finish(error); }
      }
      target.addEventListener(event, check);
      watchWorker?.addEventListener('statechange', check);
      try { start(); } catch (error) { finish(error); return; }
      check();
    });
  }

  async function workerBuild(worker, milliseconds = 10000) {
    const channel = new MessageChannel();
    try {
      return await timed(() => new Promise(resolve => {
        channel.port1.onmessage = event => resolve(event.data);
        worker.postMessage({ type: 'sch-build' }, [channel.port2]);
      }), milliseconds);
    } finally {
      channel.port1.close();
    }
  }

  function draftOpen() {
    const draft = document.querySelector('.ov:not([hidden]) :is(form:not([hidden]),.income-editor-sheet)');
    if (!draft) return false;
    document.dispatchEvent(new Event('sch-update-draft'));
    return true;
  }

  function keepDraft(version) {
    if (!draftOpen()) return false;
    state.installing = false;
    state.web = { version, message: 'Доступно обновление.' };
    render();
    return true;
  }

  async function openUpdatedPage(version, url, savedRaw) {
    if (keepDraft(version)) return;
    // Activation is asynchronous: a sync or another tab may have changed the
    // profile since the checkpoint. Recheck before the final user navigation.
    if (!window.schUpdateSnapshotCurrent(savedRaw)) savedRaw = await checkpoint(version);
    if (keepDraft(version)) return;
    if (!window.schUpdateSnapshotCurrent(savedRaw)) throw Object.assign(new Error(), { checkpoint: true });
    // Keep the loader and duplicate-click guard until this page is replaced.
    // If a race (or another page guard) still asks the user to stay, allow a
    // fresh explicit attempt instead of spinning forever on the old page.
    window.addEventListener('beforeunload', event => {
      if (!event.defaultPrevented) return;
      setTimeout(() => {
        if (!state.installing) return;
        state.installing = false;
        state.web = { version, error: true, message: 'Обновление отложено. Повтори чуть позже.' };
        render();
      }, 500);
    }, { once: true });
    if (url) location.replace(url.href);
    else location.reload();
  }

  // The full offline shell is ~20 MiB. On a 1 Mbps connection that alone
  // needs about 160 seconds; a 20-second statechange timeout does not cancel
  // the actual installation, so it only causes a false failure and second click.
  const shellInstallMs = 240000;
  function remaining(deadline) {
    return Math.max(1, deadline - Date.now());
  }

  async function installedWorker(reg, deadline, reuse = true) {
    let worker = reuse && (reg.installing || reg.waiting);
    if (!worker) {
      await timed(() => reg.update(), remaining(deadline));
      worker = reg.installing || reg.waiting || reg.active;
    }
    if (!worker) throw new Error('Service worker missing');
    await waitFor(worker, 'statechange', () => {
      if (worker.state === 'redundant') throw new Error('Service worker installation failed');
      return ['installed', 'activating', 'activated'].includes(worker.state);
    }, undefined, remaining(deadline));
    return worker;
  }

  async function checkpoint(version) {
    const syncDeadline = performance.now() + 30000;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (window.schUpdateSyncPending()) {
        state.installMessage = 'Жду синхронизацию с Диском…';
        render();
        try { await window.schWaitUpdateSync(syncDeadline); }
        catch (_) { throw Object.assign(new Error(), { syncPending: true }); }
      }
      let raw;
      try { raw = await window.schBeforeUpdate(build, version); }
      catch (_) { throw Object.assign(new Error(), { checkpoint: true }); }
      if (window.schUpdateSnapshotCurrent(raw)) return raw;
    }
    throw Object.assign(new Error(), { checkpoint: true });
  }

  async function installWeb() {
    let version = state.web?.version;
    if (!version || busy() || draftOpen()) return;
    state.installing = true;
    state.installMessage = 'Загружаю обновление…';
    startMagic();
    state.web = { message: state.installMessage };
    render();
    let slow;
    try {
      let reg = null;
      if (canUseWorker()) {
        try { reg = await timed(registerWorker); }
        catch (error) { if (navigator.serviceWorker.controller) throw error; }
      }
      if (!reg) {
        const url = new URL(location.href);
        url.searchParams.set('sch-refresh', version);
        const html = await fetchFresh(url, response => response.text());
        if (new DOMParser().parseFromString(html, 'text/html').querySelector(buildMeta)?.content !== version) {
          throw new Error('Web build changed');
        }
        if (keepDraft(version)) return;
        const savedRaw = await checkpoint(version);
        await openUpdatedPage(version, url, savedRaw);
        return;
      }

      const serviceWorkers = navigator.serviceWorker;
      const deadline = Date.now() + shellInstallMs;
      slow = setTimeout(() => {
        if (!state.installing) return;
        state.installMessage = 'Загрузка файлов может занять несколько минут…';
        render();
      }, 20000);

      // The browser may already be downloading this shell (or have a waiting
      // worker). Join that installation instead of starting another update.
      let worker = await installedWorker(reg, deadline);
      let actual = await workerBuild(worker, Math.min(10000, remaining(deadline)));
      // A deployment may have changed even if a waiting worker matches the
      // old banner. Confirm the current published build before activation.
      let latest = await checkWeb();
      if (latest.current) {
        state.installing = false;
        state.web = latest;
        render();
        return;
      }
      version = latest.version;
      if (actual !== version) {
        // A stale waiting worker is not the latest shell. Check the
        // registration once more within the same download deadline.
        worker = await installedWorker(reg, deadline, false);
        actual = await workerBuild(worker, Math.min(10000, remaining(deadline)));
        latest = await checkWeb();
        if (latest.current) {
          state.installing = false;
          state.web = latest;
          render();
          return;
        }
        version = latest.version;
      }
      if (!isBuild(actual) || actual !== version) throw new Error('Web build changed');
      if (keepDraft(version)) return;
      clearTimeout(slow);
      const savedRaw = await checkpoint(version);
      if (keepDraft(version)) return;
      state.installMessage = 'Устанавливаю обновление…';
      render();
      await new Promise((resolve, reject) => {
        const channel = new MessageChannel();
        const timer = setTimeout(() => done(new Error('Service worker timeout')), remaining(deadline));
        function done(error) {
          clearTimeout(timer);
          serviceWorkers.removeEventListener('controllerchange', check);
          worker.removeEventListener('statechange', check);
          channel.port1.close();
          if (error) reject(error);
          else resolve();
        }
        function check() {
          try {
            if (worker.state === 'redundant') throw new Error('Service worker activation failed');
            if (serviceWorkers.controller === worker) done();
          } catch (error) {
            done(error);
          }
        }
        channel.port1.onmessage = event => {
          if (event.data?.ok === false) done(new Error('Service worker activation failed'));
        };
        serviceWorkers.addEventListener('controllerchange', check);
        worker.addEventListener('statechange', check);
        worker.postMessage({ type: 'sch-activate', version }, [channel.port2]);
        check();
      });
      await openUpdatedPage(version, undefined, savedRaw);
    } catch (error) {
      state.installing = false;
      state.web = { version, error: true, message: error?.syncPending ? 'Диск ещё синхронизируется. Повтори обновление чуть позже.' : error?.checkpoint ? 'Не удалось сохранить копию. Обновление отложено. Повтори или сохрани файл в настройках копий.' : installError };
      render();
    } finally {
      clearTimeout(slow);
      stopMagic();
    }
  }

  return { markup, check, installWeb, start };
})();
