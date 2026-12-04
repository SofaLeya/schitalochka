async function continueIncome(page) {
  await page.locator('#fm button[type=submit]').click();
}

async function startIncome(page, kind = 'other') {
  await page.locator('[data-a=incomeKind][data-v=' + kind + ']').click();
  await continueIncome(page);
}

async function openIncomeSection(page, section) {
  await page.locator('[data-a=incomeSection][data-v=' + section + ']').click();
}

module.exports = { continueIncome, startIncome, openIncomeSection };
