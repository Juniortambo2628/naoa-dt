import { test, expect } from '@playwright/test';
import { loginAsAdmin } from './helpers/admin-pages';

/*
 * On a laptop-sized screen the Gifts page fits the window and only its list
 * panel scrolls. The M-Pesa view must sit in that panel too, or the bottom of
 * it (payments, the Connect M-Pesa form) is cut off with no way to reach it.
 */
test.use({ viewport: { width: 1280, height: 720 } });

test('the M-Pesa gifts view scrolls to its end', async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto('/admin/dashboard/gifts', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /M-Pesa gifts/ }).first().click();
  await page.waitForTimeout(800);

  const cutOff = await page.evaluate(() => {
    // Scroll, as far down as it goes, everything a person can scroll: the page
    // and scroll regions. (Script can move a box that hides its overflow too;
    // a person can't, so those don't count.)
    const scrollable = (el) => ['auto', 'scroll'].includes(getComputedStyle(el).overflowY);
    for (const el of [document.scrollingElement, ...[...document.querySelectorAll('body *')].filter(scrollable)]) {
      el.scrollTop = el.scrollHeight;
    }
    // The end of the M-Pesa view: the lowest box of the page's main content.
    const main = document.querySelector('[data-layout]');
    const bottoms = [...main.querySelectorAll('*')]
      .filter((el) => el.getBoundingClientRect().height > 0 && getComputedStyle(el).position !== 'fixed')
      .map((el) => el.getBoundingClientRect().bottom);
    return Math.round(Math.max(...bottoms) - window.innerHeight);
  });
  expect(cutOff, 'pixels of the M-Pesa view below the window that cannot be scrolled to').toBeLessThanOrEqual(1);
});
