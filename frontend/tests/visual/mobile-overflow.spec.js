import { test, expect } from '@playwright/test';
import { loginAsAdmin, ADMIN_PAGES } from './helpers/admin-pages';

/*
 * No admin page may scroll sideways on a phone. Phone Safari pans the page
 * even where the body clips overflow, so a card wider than its column shows
 * as the layout spilling off the screen. Uses a realistic guest list: long
 * names and full to-do lists are what push cards wider (e.g. a grid with no
 * mobile columns sizing itself to a truncated name).
 */
test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });

const NAMES = ['Richard Ayah', 'Kevin Tambo', 'Namrata Bhagia', 'Petra Ojinaka', 'Jeff Adam Richard Emmanuel', 'Marc Reeve-Newson'];
const GUESTS = Array.from({ length: 230 }, (_, i) => ({
  id: i + 1,
  name: NAMES[i % NAMES.length] + (i >= NAMES.length ? ` ${i}` : ''),
  email: `guest${i}@example.com`,
  phone: '0712345678',
  group: 'Family',
  rsvp_status: i < 186 ? 'confirmed' : 'pending',
  table_id: null,
  plus_ones: [],
  invitation: i < 220 ? { status: 'sent', sent_at: '2026-10-01T10:00:00Z' } : null,
  updated_at: '2026-12-10T08:00:00Z',
  created_at: '2026-09-01T10:00:00Z',
}));

test.describe('Mobile: no sideways scroll', () => {
  for (const { name, path } of ADMIN_PAGES) {
    test(`${name} fits a 375px screen`, async ({ page }) => {
      await loginAsAdmin(page);
      // After the helper's catch-all, so this one answers the guest list.
      await page.route(/\/api\/guests(\?.*)?$/, (route) => (route.request().method() === 'GET'
        ? route.fulfill({ json: { success: true, data: GUESTS } })
        : route.fallback()));
      await page.goto(path, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1000);

      const overflow = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        // Inside a sideways scroller, or a fixed layer (which never widens the page).
        const exempt = (el) => {
          for (let a = el; a && a !== document.body; a = a.parentElement) {
            const style = getComputedStyle(a);
            if (style.position === 'fixed') return true;
            if (a !== el && ['auto', 'scroll'].includes(style.overflowX)) return true;
          }
          return false;
        };
        // Outermost elements past the right edge.
        return [...document.querySelectorAll('body *')].filter((el) => {
          const box = el.getBoundingClientRect();
          if (!box.width || box.right <= vw + 1 || exempt(el)) return false;
          return el.parentElement.getBoundingClientRect().right <= vw + 1;
        }).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)} (${Math.round(el.getBoundingClientRect().width)}px)`);
      });
      expect(overflow, 'elements wider than the screen').toEqual([]);
    });
  }
});
