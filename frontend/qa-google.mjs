// Debug: check the Google button flow directly in the page
export default async function run(page) {
  const out = {};
  await page.waitForTimeout(1200);
  page.on("dialog", async (dialog) => {
    out.dialogMessage = dialog.message();
    await dialog.accept("student.qa@sode-edu.in").catch(() => {});
  });
  await page.locator(".google-sso-btn").click();
  await page.waitForTimeout(1500);
  out.errorBanner = await page
    .locator(".login-error-banner")
    .innerText()
    .catch(() => null);
  out.successBanner = await page
    .locator(".login-success-banner")
    .innerText()
    .catch(() => null);
  out.navCount = await page.locator(".nav-item").count();
  out.sidebarRole = await page
    .locator(".role-chip")
    .innerText()
    .catch(() => null);
  return out;
}
