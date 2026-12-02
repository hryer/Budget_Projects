// End-to-end tests for Budgety. Run against the Docker image:
//   docker run -d --rm --name budgety -p 127.0.0.1:8080:8080 budget-projects-web
//   BASE_URL=http://127.0.0.1:8080/ npx playwright test
const { test, expect } = require('@playwright/test');
const http = require('http');
const { open, setType, fill, addItem, deleteItem } = require('./helpers');

const NBSP = ' ';
const money = (sign, n) => sign + NBSP + n;

// Collect console errors, page errors and failed / non-2xx requests.
function watch(page) {
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => problems.push('failed: ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(r.status() + ': ' + r.url()); });
  return problems;
}

test.describe('page health', () => {
  test('loads with 200, no console errors, no failed requests, no external requests', async ({ page, baseURL }) => {
    const problems = watch(page);
    const external = [];
    page.on('request', (r) => { if (!r.url().startsWith(new URL(baseURL).origin)) external.push(r.url()); });
    const res = await page.goto('./');
    expect(res.status()).toBe(200);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveTitle('Budgety');
    expect(await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family)))
      .toEqual(expect.arrayContaining(['Manrope', 'Fraunces']));
    // exercise every state once so lazily used assets are requested too
    await page.click('.add__sample');
    await deleteItem(page, 'inc-0');
    await page.click('.add__btn');
    expect(problems).toEqual([]);
    expect(external).toEqual([]);
  });

  test('every static asset returns 200 and there are no broken images', async ({ page, request }) => {
    await open(page);
    for (const path of ['./', 'style.css', 'app.js', 'favicon.svg',
      'fonts/manrope-latin-wght-normal.woff2', 'fonts/fraunces-latin-wght-normal.woff2']) {
      const r = await request.get(path);
      expect(r.status(), path).toBe(200);
    }
    const broken = await page.evaluate(() => [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).length);
    expect(broken).toBe(0);
  });

  test('healthz and security headers', async ({ request }) => {
    const h = await request.get('healthz');
    expect(h.status()).toBe(200);
    expect(await h.text()).toBe('ok');
    const r = await request.get('./');
    expect(r.headers()['x-content-type-options']).toBe('nosniff');
    expect(r.headers()['x-frame-options']).toBe('SAMEORIGIN');
  });

  test('there is no admin panel or login: unknown paths are 404', async ({ request }) => {
    for (const p of ['admin/', 'login', 'admin.php']) {
      expect((await request.get(p)).status(), p).toBe(404);
    }
  });
});

test.describe('budget flows', () => {
  test.beforeEach(async ({ page }) => { await open(page); });

  test('empty state', async ({ page }) => {
    await expect(page.locator('.budget__title--month')).toHaveText('December 2017');
    await expect(page.locator('.budget__value')).toHaveText(money('+', '0.00'));
    await expect(page.locator('.budget__expenses--percentage')).toHaveText('—');
    await expect(page.locator('.income .ledger__empty')).toBeVisible();
    await expect(page.locator('.expenses .ledger__empty')).toBeVisible();
    await expect(page.locator('.income__count')).toHaveText('0');
  });

  test('add income, then an expense, updates totals and percentages', async ({ page }) => {
    await addItem(page, 'inc', 'Salary', 4200);
    await expect(page.locator('#inc-0 .item__description')).toHaveText('Salary');
    await expect(page.locator('#inc-0 .item__value')).toHaveText(money('+', '4,200.00'));
    await expect(page.locator('.budget__income--value')).toHaveText(money('+', '4,200.00'));
    await expect(page.locator('.add__description')).toHaveValue('');
    await expect(page.locator('.add__description')).toBeFocused();
    await expect(page.locator('.income .ledger__empty')).toBeHidden();

    await addItem(page, 'exp', 'Apartment rent', 1050);
    await expect(page.locator('#exp-0 .item__value')).toHaveText(money('-', '1,050.00'));
    await expect(page.locator('#exp-0 .item__percentage')).toHaveText('25%');
    expect(await page.locator('#exp-0').evaluate((el) => el.style.getPropertyValue('--share'))).toBe('25%');
    await expect(page.locator('.budget__value')).toHaveText(money('+', '3,150.00'));
    await expect(page.locator('.budget__expenses--value')).toHaveText(money('-', '1,050.00'));
    await expect(page.locator('.budget__expenses--percentage')).toHaveText('25%');
    await expect(page.locator('.meter')).toHaveAttribute('aria-valuenow', '25');
    await expect(page.locator('.expenses__count')).toHaveText('1');
  });

  test('type switch recolours the form and relabels the button', async ({ page }) => {
    await expect(page.locator('.add__btn')).toHaveText('Add income');
    await setType(page, 'exp');
    await expect(page.locator('.composer')).toHaveAttribute('data-mode', 'exp');
    await expect(page.locator('.add__btn')).toHaveText('Add expense');
    // the switch is a real radio group, so arrow keys work
    await page.focus('#type-exp');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#type-inc')).toBeChecked();
    await expect(page.locator('.add__btn')).toHaveText('Add income');
  });

  test('summary shows spent/left split and a daily allowance for the days left in the month', async ({ page }) => {
    // the clock is fixed at 2 December 2026, so 30 days are left including today
    await expect(page.locator('.summary__daily')).toContainText('Add your income');
    await expect(page.locator('.meter__left')).toBeHidden();
    await addItem(page, 'inc', 'Salary', 3000);
    await addItem(page, 'exp', 'Rent', 900);
    await expect(page.locator('.meter__left')).toHaveText('70% left');
    await expect(page.locator('.summary__daily')).toHaveText('About 70.00 a day for the 30 days left in December.');
    await addItem(page, 'exp', 'Car', 2100);
    await expect(page.locator('.budget__value')).toHaveText(money('+', '0.00'));
    await expect(page.locator('.summary__daily')).toContainText('nothing left for the rest of December');
    await addItem(page, 'exp', 'Taxi', 45.5);
    await expect(page.locator('.meter__left')).toHaveText('2% over');
    await expect(page.locator('.summary__daily')).toHaveText('You are 45.50 over budget this month.');
  });

  test('amount field shows the entry sign and a live "available after" preview', async ({ page }) => {
    const preview = page.locator('.add__preview');
    await expect(page.locator('.amount__sign')).toHaveText('+');
    await expect(preview).toBeHidden();
    await addItem(page, 'inc', 'Salary', 100);
    await expect(preview).toBeHidden();
    await setType(page, 'exp');
    await expect(page.locator('.amount__sign')).toHaveText('−');
    await page.fill('.add__value', '40');
    await expect(preview).toHaveText('Available after this entry: ' + money('+', '60.00'));
    await page.fill('.add__value', '140');
    await expect(preview).toHaveClass(/is-negative/);
    await expect(preview.locator('strong')).toHaveText(money('-', '40.00'));
    // switching the type recalculates the preview
    await setType(page, 'inc');
    await expect(preview.locator('strong')).toHaveText(money('+', '240.00'));
    await page.fill('.add__value', '0');
    await expect(preview).toBeHidden();
  });

  test('expense rows carry a share-of-income bar', async ({ page }) => {
    await page.click('.add__sample');
    const fill = page.locator('#exp-0 .item__bar-fill');
    await expect(fill).toBeVisible();
    const [bar, f] = await Promise.all([
      page.locator('#exp-0 .item__bar').evaluate((el) => el.getBoundingClientRect().width),
      fill.evaluate((el) => el.getBoundingClientRect().width),
    ]);
    expect(Math.round((f / bar) * 100)).toBe(26);
    await expect(page.locator('.income__list .item__bar')).toHaveCount(0);
  });

  test('Enter in a field submits the form', async ({ page }) => {
    await page.fill('.add__description', 'Bonus');
    await page.fill('.add__value', '300');
    await page.press('.add__value', 'Enter');
    await expect(page.locator('#inc-0')).toContainText('Bonus');
  });

  test('validation: empty description, missing amount, zero amount', async ({ page }) => {
    const err = page.locator('.add__error');
    await page.click('.add__btn');
    await expect(err).toBeVisible();
    await expect(err).toContainText('description');
    await expect(page.locator('.add__description')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('.add__description')).toBeFocused();

    await page.fill('.add__description', 'Coffee');
    await expect(err).toBeHidden();
    await page.click('.add__btn');
    await expect(err).toContainText('Enter an amount');
    await expect(page.locator('.add__value')).toHaveAttribute('aria-invalid', 'true');

    await page.fill('.add__value', '0.001');
    await page.click('.add__btn');
    await expect(err).toContainText('more than 0.00');
    await page.fill('.add__value', '-5');
    await page.click('.add__btn');
    await expect(err).toContainText('more than 0.00');

    await expect(page.locator('.item')).toHaveCount(0);
    await page.fill('.add__value', '3.5');
    await page.click('.add__btn');
    await expect(err).toBeHidden();
    await expect(page.locator('.item')).toHaveCount(1);
  });

  test('sample data loads seven entries once', async ({ page }) => {
    await page.click('.add__sample');
    await expect(page.locator('.income__list .item')).toHaveCount(3);
    await expect(page.locator('.expenses__list .item')).toHaveCount(4);
    await expect(page.locator('.budget__value')).toHaveText(money('+', '3,202.33'));
    await expect(page.locator('.budget__expenses--percentage')).toHaveText('38%');
    await expect(page.locator('.add__sample')).toBeHidden();
  });

  test('delete income and expense items', async ({ page }) => {
    await page.click('.add__sample');
    await deleteItem(page, 'exp-1');
    await expect(page.locator('#exp-1')).toHaveCount(0);
    await expect(page.locator('.budget__expenses--value')).toHaveText(money('-', '1,532.89'));
    // focus moves to the next row's delete button
    await expect(page.locator('#exp-2 .item__delete--btn')).toBeFocused();

    await deleteItem(page, 'inc-0');
    await expect(page.locator('.budget__income--value')).toHaveText(money('+', '970.50'));
    // income dropped, so expense percentages are recalculated
    await expect(page.locator('#exp-0 .item__percentage')).toHaveText('139%');
    await expect(page.locator('.meter')).toHaveClass(/is-over/);
    await expect(page.locator('.income__count')).toHaveText('2');

    // a new item never reuses a deleted id
    await addItem(page, 'exp', 'Taxi', 20);
    await expect(page.locator('#exp-4')).toContainText('Taxi');
  });

  test('deleting every income shows the empty state and a dash for percentages', async ({ page }) => {
    await addItem(page, 'inc', 'Salary', 100);
    await addItem(page, 'exp', 'Lunch', 10);
    await deleteItem(page, 'inc-0');
    await expect(page.locator('.income .ledger__empty')).toBeVisible();
    await expect(page.locator('#exp-0 .item__percentage')).toHaveText('—');
    await expect(page.locator('.budget__value')).toHaveText(money('-', '10.00'));
    await expect(page.locator('.summary')).toHaveClass(/is-deficit/);
  });

  test('Enter on a delete button deletes only, it does not also add an item', async ({ page }) => {
    await addItem(page, 'inc', 'Salary', 100);
    await addItem(page, 'inc', 'Gift', 50);
    await page.fill('.add__description', 'Half typed');
    await page.fill('.add__value', '9');
    await page.focus('#inc-0 .item__delete--btn');
    await page.keyboard.press('Enter');
    await expect(page.locator('.income__list .item')).toHaveCount(1);
    await expect(page.locator('.add__description')).toHaveValue('Half typed');
  });

  test('user text is escaped, amounts are cent exact', async ({ page }) => {
    let dialog = false;
    page.on('dialog', async (d) => { dialog = true; await d.dismiss(); });
    await addItem(page, 'inc', '<img src=x onerror=alert(1)> $& $1', 0.1);
    await addItem(page, 'inc', 'b', 0.2);
    await expect(page.locator('#inc-0 .item__description')).toHaveText('<img src=x onerror=alert(1)> $& $1');
    await expect(page.locator('.income__list img')).toHaveCount(0);
    await expect(page.locator('.budget__value')).toHaveText(money('+', '0.30'));
    await addItem(page, 'exp', 'Big', 1234567.891);
    await expect(page.locator('#exp-0 .item__value')).toHaveText(money('-', '1,234,567.89'));
    expect(dialog).toBe(false);
  });

  test('delete buttons are always visible and labelled', async ({ page }) => {
    await page.click('.add__sample');
    const btn = page.locator('#exp-0 .item__delete--btn');
    await expect(btn).toBeVisible();
    await expect(btn).toHaveAttribute('aria-label', 'Delete Apartment rent');
    await expect(page.getByLabel('Description')).toBeVisible();
    await expect(page.getByLabel('Amount')).toBeVisible();
  });
});

test.describe('mobile', () => {
  for (const width of [360, 390]) {
    test(`no horizontal overflow at ${width}px in every state`, async ({ browser, baseURL }) => {
      const ctx = await browser.newContext({ baseURL, viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      const problems = watch(page);
      await open(page);
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(await overflow()).toBe(0);
      await page.click('.add__btn');
      expect(await overflow()).toBe(0);
      await page.tap('.add__sample');
      await addItem(page, 'exp', 'Annual car insurance renewal including roadside assistance and glass cover', 1234567.89);
      expect(await overflow()).toBe(0);
      // tap to delete works without hover
      await page.locator('#exp-0 .item__delete--btn').tap();
      await expect(page.locator('#exp-0')).toHaveCount(0);
      expect(await overflow()).toBe(0);
      expect(problems).toEqual([]);
      await ctx.close();
    });
  }
});

test.describe('served under /demo/budget_projects/ behind a prefix-stripping proxy', () => {
  let server; let proxyBase;

  test.beforeAll(async ({}, info) => {
    const target = new URL(info.project.use.baseURL);
    const PREFIX = '/demo/budget_projects';
    server = http.createServer((req, res) => {
      if (!req.url.startsWith(PREFIX + '/')) { res.writeHead(404); res.end(); return; }
      const up = http.request({
        host: target.hostname, port: target.port, method: req.method,
        path: req.url.slice(PREFIX.length), headers: { ...req.headers, host: target.host },
      }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
      up.on('error', () => { res.writeHead(502); res.end(); });
      req.pipe(up);
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    proxyBase = `http://127.0.0.1:${server.address().port}${PREFIX}/`;
  });

  test.afterAll(async () => { await new Promise((r) => server.close(r)); });

  test('page, assets and flows work under the prefix', async ({ page }) => {
    const problems = watch(page);
    await open(page, proxyBase);
    await page.click('.add__sample');
    await addItem(page, 'exp', 'Taxi', 12.5);
    await deleteItem(page, 'exp-0');
    await expect(page.locator('.expenses__list .item')).toHaveCount(4);
    expect(await page.evaluate(() => document.fonts.check('16px Manrope'))).toBe(true);
    expect(problems).toEqual([]);
  });
});
