export default async function run(page, ui) {
  const out = {};
  await page.waitForTimeout(1500);

  // 1. Login page renders
  out.hasBrand = await page
    .locator("text=CampusCare")
    .first()
    .isVisible()
    .catch(() => false);
  // Demo cards must be gone
  out.noDemoCards = (await page.locator(".demo-card").count()) === 0;
  out.emailField = await page.locator("#login-email").count();
  out.pwField = await page.locator("#login-password").count();
  out.hasForgotLink = await page
    .locator("text=Forgot Password?")
    .first()
    .isVisible()
    .catch(() => false);
  out.hasGoogleButton = await page
    .locator(".google-sso-btn, .google-signin-button")
    .first()
    .isVisible()
    .catch(() => false);

  // 2. Invalid login shows readable error
  await page.locator("#login-email").fill("unknown@invalid.example");
  await page.locator("#login-password").fill("wrongpass");
  await page.locator("button[type=submit]").click();
  await page.waitForTimeout(1200);
  out.invalidError = await page
    .locator(".login-error-banner")
    .innerText()
    .catch(() => null);

  // 3. Show/hide password toggle
  await page.locator(".password-toggle-btn").click();
  out.pwTypeAfterToggle = await page
    .locator("#login-password")
    .getAttribute("type");

  // 4. Forgot password screen opens
  await page.locator("text=Forgot Password?").click();
  await page.waitForTimeout(400);
  out.forgotScreen = await page
    .locator("text=Send Password Reset Email")
    .first()
    .isVisible()
    .catch(() => false);

  return out;
}
