const { expect } = require('@playwright/test');

async function openPlanMore(page) {
  const more = page.locator('details.plan-more');
  await expect(more).toBeVisible();
  if ((await more.getAttribute('open')) === null) await more.locator('summary').click();
  await expect(more).toHaveAttribute('open', '');
  return more;
}

/** Scroll a Plan → Ещё link clear of the fixed tab bar / toast, then click. */
async function clickPlanMoreLink(page, name) {
  const toast = page.locator('#toast');
  await expect(toast).toBeHidden();

  await expect
    .poll(
      async () => {
        const more = page.locator('details.plan-more');
        if ((await more.getAttribute('open')) === null) {
          await more.locator('summary').click();
          return false;
        }
        const btn = more.getByRole('button', { name, exact: true });
        if (!(await btn.count()) || !(await btn.isVisible())) return false;
        return btn.evaluate(el => {
          const tabs = document.getElementById('tabs');
          const toastEl = document.getElementById('toast');
          if (toastEl && !toastEl.hidden && !toastEl.classList.contains('leaving')) return false;
          const limit = (tabs ? tabs.getBoundingClientRect().top : innerHeight) - 12;
          let r = el.getBoundingClientRect();
          if (r.bottom > limit || r.top < 8) {
            el.scrollIntoView({ block: 'center', inline: 'nearest' });
            r = el.getBoundingClientRect();
            if (r.bottom > limit) window.scrollBy(0, r.bottom - limit + 16);
            r = el.getBoundingClientRect();
          }
          if (r.bottom > limit + 1 || r.top < 0) return false;
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return !!(top && (top === el || el.contains(top)));
        });
      },
      { timeout: 15_000 }
    )
    .toBe(true);

  await page.locator('details.plan-more').getByRole('button', { name, exact: true }).click();
}

module.exports = { openPlanMore, clickPlanMoreLink };
