// Shared helpers for the e2e suite and the screenshot script. They only use
// the app's stable hooks (.add__type, .add__description, .add__value,
// .add__btn, .add__sample, #inc-N / #exp-N, .item__delete--btn) so the same
// steps drive both the old and the revamped UI.

const FIXED_NOW = new Date('2026-12-02T10:00:00');

async function open(page, path) {
  await page.clock.setFixedTime(FIXED_NOW);
  await page.goto(path || './');
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
}

async function setType(page, type) {
  const isSelect = await page.locator('.add__type').evaluate((el) => el.tagName === 'SELECT');
  if (isSelect) await page.selectOption('.add__type', type);
  else await page.locator(`.add__type [data-type="${type}"]`).click();
}

async function fill(page, type, description, value) {
  await setType(page, type);
  await page.fill('.add__description', description);
  await page.fill('.add__value', String(value));
}

async function addItem(page, type, description, value) {
  await fill(page, type, description, value);
  await page.click('.add__btn');
}

async function deleteItem(page, id) {
  const row = page.locator('#' + id);
  await row.hover();
  await row.locator('.item__delete--btn').click();
}

module.exports = { FIXED_NOW, open, setType, fill, addItem, deleteItem };
