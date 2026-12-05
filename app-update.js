/* Версии сайта и Android-оболочки выпускаются независимо. */
const AppUpdate = (() => {
  const buildMeta = 'meta[name="app-build"]';
  const build = document.querySelector(buildMeta).content;
  const isBuild = value => /^[0-9a-f]{7,40}$/.test(value);
  const rustoreUrl = 'https://www.rustore.ru/catalog/app/io.github.sofaleya.schitalochka';
  const releaseUrl = 'https://api.github.com/repos/sofaleya/schitalochka/releases/tags/apk';
  const apkUrl = 'https://github.com/SofaLeya/schitalochka/releases/download/apk/schitalochka.apk';
  const connectionError = 'Не удалось проверить обновление. Проверь подключение и попробуй снова.';
  const state = { web: null, android: null, checking: false, installing: false };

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
    if (!android.code) return 'версия недоступна';
    const code = `сборка ${android.code}`;
    return android.name ? `${escape(android.name)} (${code})` : code;
  }

  function statusHtml(result, web) {
    if (!result) return '';
    const label = android ? (web ? 'Веб · ' : (android.source === 'rustore' ? 'RuStore · ' : 'Android · ')) : '';
    return `<p class="fine">${label}${result.message}</p>`;
  }

  function actionsHtml() {
    const webAction = state.web?.version && !state.installing
      ? '<button type="button" class="btn sm" data-a="installWebUpdate">Обновить веб-версию</button>' : '';
    const androidAction = state.android?.version && android.source !== 'rustore'
      ? `<a class="btn sm" href="${apkUrl}">Скачать APK</a>` : '';
    const offerStore = android?.bridge && (android.source === 'unknown' ||
      (android.source === 'rustore' && (state.android?.version || state.android?.error)));
    const buttons = webAction + androidAction + (offerStore ? storeLink : '');
    return (buttons ? `<div class="btns about-actions">${buttons}</div>` : '') +
      (androidAction || (offerStore && android.source === 'rustore' && state.android?.version)
        ? '<p class="fine">Установи обновление поверх текущей версии, чтобы сохранить данные.</p>' : '');
  }

  function markup() {
    if (android?.source === 'acceptance') {
      return '<p class="fine">Изолированная тестовая сборка Android. Обновления из магазинов отключены.</p>';
    }
    const webVersion = isBuild(build) ? displayBuild(build) : 'локальная сборка';
    return `<p class="fine">${android ? 'Веб-версия' : 'Версия веб-приложения'} ${webVersion}</p>` +
      (android ? `<p class="fine">Android · ${androidVersion()}</p>` : '') +
      `<button type="button" class="btn ghost sm" data-a="checkAppUpdate"${busy() ? ' disabled' : ''}>Проверить обновление</button>` +
      `<div id="app-update-status" role="status">${statusHtml(state.web, true)}${statusHtml(state.android, false)}</div>` +
      `<div id="app-update-actions" class="f" style="gap:8px">${actionsHtml()}</div>`;
  }

  function render() {
    const status = document.getElementById('app-update-status');
    if (!status) return;
    document.querySelector('[data-a="checkAppUpdate"]').disabled = busy();
    status.innerHTML = statusHtml(state.web, true) + statusHtml(state.android, false);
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
    if (latest === build) return { message: 'Установлена последняя версия.' };
    return { version: latest, message: `Доступно обновление до ${displayBuild(latest)}.` };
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
    if (!android.code) return { message: 'Версию установленного APK определить не удалось.' };
    if (android.source === 'rustore') {
      const latest = await checkStore();
      return latest > android.code
        ? { version: latest, message: `Доступно обновление до сборки ${latest}.` }
        : { message: 'Установлена последняя версия.' };
    }
    const release = await fetchFresh(releaseUrl, response => response.json());
    const latest = Number(String(release.body || '').match(/Сборка №(\d+)/)?.[1]);
    if (!Number.isSafeInteger(latest) || latest < 1 || release.draft || release.prerelease ||
        !release.assets?.some(asset => asset.name === 'schitalochka.apk' && asset.state === 'uploaded')) {
      throw new Error('Invalid APK release');
    }
    if (latest > android.code) return { version: latest, message: `Доступна сборка ${latest} в GitHub.` };
    return { message: 'Новых сборок APK в GitHub нет.' };
  }

  async function check() {
    if (busy()) return;
    state.checking = true;
    state.web = { message: 'Проверяю обновление…' };
    state.android = android ? { message: 'Проверяю обновление…' } : null;
    render();
    async function checkChannel(channel, load) {
      try { state[channel] = await load(); }
      catch (_) { state[channel] = { message: connectionError, error: true }; }
      render();
    }
    const checks = [checkChannel('web', checkWeb)];
    if (android) checks.push(checkChannel('android', checkAndroid));
    await Promise.all(checks);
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
  }

  function waitFor(target, event, read, start = () => {}) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error('Service worker timeout')), 20000);
      function finish(error) {
        clearTimeout(timer);
        target.removeEventListener(event, check);
        if (error) reject(error);
        else resolve();
      }
      function check() {
        try { if (read()) finish(); } catch (error) { finish(error); }
      }
      target.addEventListener(event, check);
      try { start(); } catch (error) { finish(error); return; }
      check();
    });
  }

  async function workerBuild(worker) {
    const channel = new MessageChannel();
    try {
      return await timed(() => new Promise(resolve => {
        channel.port1.onmessage = event => resolve(event.data);
        worker.postMessage({ type: 'sch-build' }, [channel.port2]);
      }), 2000);
    } finally {
      channel.port1.close();
    }
  }

  function openUpdatedPage(version, url) {
    state.installing = false;
    state.web = { version, message: 'Обновление готово к установке.' };
    render();
    if (url) location.replace(url.href);
    else location.reload();
  }

  async function installWeb() {
    const version = state.web?.version;
    if (!version || busy()) return;
    state.installing = true;
    state.web = { message: 'Загружаю обновление…' };
    render();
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
        openUpdatedPage(version, url);
        return;
      }

      const serviceWorkers = navigator.serviceWorker;
      await timed(() => reg.update(), 20000);
      const worker = reg.installing || reg.waiting || reg.active;
      if (!worker) throw new Error('Service worker missing');
      await waitFor(worker, 'statechange', () => {
        if (worker.state === 'redundant') throw new Error('Service worker installation failed');
        return ['installed', 'activating', 'activated'].includes(worker.state);
      });
      if (await workerBuild(worker) !== version) throw new Error('Web build changed');
      await waitFor(serviceWorkers, 'controllerchange', () => serviceWorkers.controller === worker,
        () => worker.postMessage({ type: 'sch-activate', version }));
      openUpdatedPage(version);
    } catch (_) {
      state.installing = false;
      state.web = { message: 'Не удалось установить обновление. Проверь подключение и повтори проверку.' };
      render();
    }
  }

  return { markup, check, installWeb, start };
})();
