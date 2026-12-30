export default async function run(page, ui) {
  const out = {};
  await page.waitForTimeout(1200);

  // Login as ADMIN (institutional account credentials come from env/seeded data)
  await page.locator("#login-email").fill(process.env.QA_ADMIN_EMAIL || "kalathooru.mech@side-edu.in");
  await page.locator("#login-password").fill(process.env.QA_ADMIN_PASSWORD || "Kalathooru@Admin2026");
  await page.locator("button[type=submit]").click();
  await page.waitForTimeout(3000);
  out.adminIn = await page
    .locator("text=ADMIN")
    .first()
    .isVisible()
    .catch(() => false);

  // Location filter on Complaints page
  await page.locator('button.nav-item:has-text("Complaints")').click();
  await page.waitForTimeout(1200);
  const locSelect = page.locator(".filter-group select").nth(2); // Category, Status, Priority, Location, Sort
  // find the Location select specifically by its label
  const locationFilter = page.locator(
    '.filter-group:has(label:text("Location:")) select',
  );
  out.locationFilterExists = await locationFilter.count();
  await locationFilter.selectOption("ECE Block");
  await page.waitForTimeout(800);
  const rows = page.locator(".cc-table tbody tr");
  out.filteredRows = await rows.count();
  const firstLoc = await rows
    .first()
    .locator(".location-cell span")
    .innerText()
    .catch(() => null);
  out.firstRowLocation = firstLoc;
  out.matchCountText = await page
    .locator("text=Registered Complaints")
    .first()
    .innerText()
    .catch(() => null);

  // Clear filters restores count
  await page.locator('button:has-text("Clear Filters")').click();
  await page.waitForTimeout(800);
  out.rowsAfterClear = await page.locator(".cc-table tbody tr").count();

  // Location sorting A-Z present
  const sortSel = page.locator('.filter-group:has(label:text("Sort:")) select');
  const opts = await sortSel.locator("option").allInnerTexts();
  out.sortOptions = opts;

  // Analytics page shows Location analytics
  await page.locator('button.nav-item:has-text("Analysis")').click();
  await page.waitForTimeout(2500);
  out.analyticsHeading = await page
    .locator("text=Campus Complaints by Location")
    .first()
    .isVisible()
    .catch(() => false);
  out.analyticsBars = await page
    .locator(".location-analytics-panel canvas")
    .count();

  // Report a Problem shows LocationSelect dropdown + Other custom field
  await page.locator('button.nav-item:has-text("Report a Problem")').click();
  await page.waitForTimeout(800);
  await page.locator(".location-select-btn").click();
  await page.waitForTimeout(300);
  const options = await page
    .locator(".location-select-menu button")
    .allInnerTexts();
  out.locationOptions = options;
  await page.locator('.location-select-menu button:has-text("Other")').click();
  await page.waitForTimeout(300);
  out.customFieldVisible = await page
    .locator("#report-location-custom")
    .isVisible()
    .catch(() => false);

  return out;
}
