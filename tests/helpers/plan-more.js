const { expect } = require('@playwright/test');

async function openPlanMore(page) {
  const more = page.locator('details.plan-more');
  await expect(more).toBeVisible();
  if (!(await more.getAttribute('open'))) await more.locator('summary').click();
  await expect(more).toHaveAttribute('open', '');
  return more;
}

/** Scroll a Plan → Ещё link clear of the fixed tab bar / toast, then click. */
async function clickPlanMoreLink(page, name) {
  const more = await openPlanMore(page);
  const btn = more.getByRole('button', { name, exact: true });
  await expect(btn).toBeVisible();
  await btn.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await expect
    .poll(() =>
      btn.evaluate(el => {
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!(top && (top === el || el.contains(top)));
      })
    )
    .toBe(true);
  await btn.click();
}

module.exports = { openPlanMore, clickPlanMoreLink };
