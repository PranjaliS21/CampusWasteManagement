export default async function run(page) {
  const out = {};
  await page.waitForTimeout(1200);

  // Login as STUDENT via institutional Gmail SSO (development mode: an
  // institutional email passed as the Google credential). This mirrors the
  // production Google flow, where new students are auto-provisioned.
  const studentEmail = process.env.QA_STUDENT_EMAIL || "student.qa@sode-edu.in";
  // window.prompt: answer with the student email before clicking the button
  page.on("dialog", (dialog) => dialog.accept(studentEmail).catch(() => {}));
  await page.locator(".google-sso-btn").click();
  await page.waitForTimeout(1500);
  await page.waitForTimeout(1500);

  out.loginStillVisible = await page.locator("#login-email").isVisible().catch(() => false);
  out.errorBanner = await page.locator(".login-error-banner").innerText().catch(() => null);
  out.navReport = await page.locator('button.nav-item:has-text("Report a Problem")').count();
  if (out.navReport === 0) return out;

  // Go to Report a Problem, fill and submit with ECE Block
  await page.locator('button.nav-item:has-text("Report a Problem")').click();
  await page.waitForTimeout(800);
  await page
    .locator('input[placeholder*="Broken bench leg"]')
    .fill("QA smoke: projector mount loose in ECE seminar hall");
  await page.locator(".form-panel select").first().selectOption("Electrical");
  await page.locator(".location-select-btn").click();
  await page
    .locator('.location-select-menu button:has-text("ECE Block")')
    .click();
  await page
    .locator("textarea")
    .fill("Automated QA submission verifying complaint storage round-trip.");
  await page.locator('button:has-text("Submit Grievance")').click();
  await page.waitForTimeout(2500);
  out.successVisible = await page
    .locator("text=Grievance Registered Successfully")
    .first()
    .isVisible()
    .catch(() => false);

  // Now logout via sidebar and confirm protected route kicks in
  await page.locator(".logout-sidebar-btn").click();
  await page.waitForTimeout(1500);
  out.backAtLogin = await page
    .locator("#login-email")
    .isVisible()
    .catch(() => false);

  return out;
}
