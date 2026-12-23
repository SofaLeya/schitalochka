const { expect } = require('@playwright/test');

const MORE_V = { 'Отпуска': 'vac', 'Дневной бюджет': 'budget' };

function planMore(page) {
  return page.locator('details.plan-more');
}

function destHeading(page, name) {
  return page.getByRole('heading', { name, exact: true });
}

async function destOpen(page, name) {
  return destHeading(page, name).isVisible().catch(() => false);
}

async function planMoreState(page, name) {
  const v = MORE_V[name] || '';
  return page.evaluate(({ name, v }) => {
    const toastEl = document.getElementById('toast');
    const toastBusy = !!(toastEl && !toastEl.hidden && !toastEl.classList.contains('leaving'));
    const more = document.querySelector('details.plan-more');
    const btn = more && (v
      ? more.querySelector('button[data-v="' + v + '"]')
      : [...more.querySelectorAll('button')].find(b => (b.textContent || '').includes(name)));
    let ready = false;
    if (btn && more && more.open && !toastBusy) {
      const tabs = document.getElementById('tabs');
      const limit = (tabs ? tabs.getBoundingClientRect().top : innerHeight) - 12;
      let r = btn.getBoundingClientRect();
      if (r.bottom > limit || r.top < 8) {
        btn.scrollIntoView({ block: 'center', inline: 'nearest' });
        r = btn.getBoundingClientRect();
        if (r.bottom > limit) window.scrollBy(0, r.bottom - limit + 16);
        r = btn.getBoundingClientRect();
      }
      if (r.bottom <= limit + 1 && r.top >= 0) {
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        ready = !!(top && (top === btn || btn.contains(top)));
      }
    }
    return {
      toastBusy,
      more: !!more,
      open: !!(more && more.open),
      ready,
    };
  }, { name, v });
}

async function openPlanMore(page) {
  await expect
    .poll(
      async () => {
        const st = await planMoreState(page, '');
        if (st.toastBusy || !st.more) return false;
        if (!st.open) {
          await planMore(page).locator('summary').click({ timeout: 1500 }).catch(() => {});
          return false;
        }
        return true;
      },
      { timeout: 15_000 }
    )
    .toBe(true);
  return planMore(page);
}

/** Wait until toast is idle and Plan → Ещё is stable, then click a fresh locator. */
async function clickPlanMoreLink(page, name) {
  const v = MORE_V[name];
  await expect
    .poll(
      async () => {
        if (await destOpen(page, name)) return true;
        const st = await planMoreState(page, name);
        if (st.toastBusy || !st.more) return false;
        if (!st.open) {
          await planMore(page).locator('summary').click({ timeout: 1500 }).catch(() => {});
          return false;
        }
        if (!st.ready) return false;
        const btn = v
          ? planMore(page).locator('button[data-v="' + v + '"]')
          : planMore(page).getByRole('button', { name, exact: true });
        try {
          await btn.click({ timeout: 1500 });
        } catch {
          return destOpen(page, name);
        }
        return destOpen(page, name);
      },
      { timeout: 15_000 }
    )
    .toBe(true);
}

module.exports = { openPlanMore, clickPlanMoreLink };
