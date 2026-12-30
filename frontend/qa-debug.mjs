export default async function run(page) {
  const out = {};
  await page.waitForTimeout(1200);
  await page.locator("#login-email").fill(process.env.QA_STUDENT_EMAIL || "student@sode-edu.in");
  await page.locator("#login-password").fill(process.env.QA_STUDENT_PASSWORD || "Student@123");
  await page.locator("button[type=submit]").click();
  await page.waitForTimeout(3000);
  await page.locator('button.nav-item:has-text("Report a Problem")').click();
  await page.waitForTimeout(1000);

  // count menus before/after clicking the toggle button
  out.menusBefore = await page.locator(".location-select-menu").count();
  await page.locator(".location-select-btn").click();
  await page.waitForTimeout(600);
  out.menusAfter = await page.locator(".location-select-menu").count();
  const texts = await page
    .locator(".location-select-menu button")
    .allInnerTexts();
  out.menuItems = texts;

  const btn = page.locator(".location-select-menu button").nth(1);
  await btn.click({ force: true, timeout: 5000 }).catch((e) => { out.clickErr = String(e).slice(0, 200); });
  await page.waitForTimeout(800);
  out.menusAfterClick = await page.locator(".location-select-menu").count();
  out.btnTextAfter = (await page.locator(".location-select-btn").innerText()).trim();
  return out;
}
