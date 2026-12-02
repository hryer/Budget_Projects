// Screenshot script: walks every meaningful state of the single page, at
// desktop (1440x900 @2x) and mobile (390x844 @3x), full page, JPEG q90.
// Skipped unless SHOTS_DIR is set, e.g.
//   SHOTS_DIR=../_revamp/budget-projects/after BASE_URL=http://127.0.0.1:8080/ \
//     npx playwright test tests/e2e/screenshots.spec.js
// The same file is run for the "before" and "after" sets so names match.
const { test } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const { open, fill, addItem, deleteItem } = require('./helpers');

const OUT = process.env.SHOTS_DIR;

const viewports = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};

const sample = async (page) => page.click('.add__sample');

const states = {
  'empty': async () => {},
  'income-form-filled': async (page) => {
    await fill(page, 'inc', 'Salary', 4200);
    await page.focus('.add__value');
  },
  'income-added': async (page) => {
    await addItem(page, 'inc', 'Salary', 4200);
  },
  'expense-form-filled': async (page) => {
    await addItem(page, 'inc', 'Salary', 4200);
    await fill(page, 'exp', 'Apartment rent', 1350);
    await page.focus('.add__value');
  },
  'expense-added': async (page) => {
    await addItem(page, 'inc', 'Salary', 4200);
    await addItem(page, 'exp', 'Apartment rent', 1350);
  },
  'sample-data': sample,
  'delete-hover': async (page) => {
    await sample(page);
    await page.locator('#exp-1').hover();
  },
  'item-deleted': async (page) => {
    await sample(page);
    await deleteItem(page, 'exp-1');
    await page.mouse.move(0, 0);
  },
  'validation-empty': async (page) => {
    await page.click('.add__btn');
  },
  'validation-amount': async (page) => {
    await fill(page, 'exp', 'Coffee', '0');
    await page.click('.add__btn');
  },
  'deficit': async (page) => {
    await addItem(page, 'inc', 'Part-time job', 900);
    await addItem(page, 'exp', 'Apartment rent', 1350);
    await addItem(page, 'exp', 'Groceries', 435.28);
  },
  'long-entries': async (page) => {
    await sample(page);
    await addItem(page, 'exp', 'Annual car insurance renewal including roadside assistance <b>and</b> glass cover', 1234567.89);
    await addItem(page, 'inc', 'Tax refund', 0.5);
    await page.mouse.move(0, 0);
  },
  'keyboard-focus': async (page) => {
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
  },
};

for (const [device, opts] of Object.entries(viewports)) {
  test.describe(`screenshots ${device}`, () => {
    test.skip(!OUT, 'set SHOTS_DIR to capture screenshots');
    test.use(opts);
    for (const [id, steps] of Object.entries(states)) {
      test(id, async ({ page }) => {
        await open(page);
        await steps(page);
        await page.waitForTimeout(150);
        const dir = path.resolve(OUT, device);
        fs.mkdirSync(dir, { recursive: true });
        await page.screenshot({
          path: path.join(dir, id + '.jpg'), type: 'jpeg', quality: 90,
          fullPage: true, animations: 'disabled', caret: 'hide',
        });
      });
    }
  });
}
