// QA runner: loads a scenario module and runs it against the dev server.
// Usage: node run-qa.mjs <scenario.mjs>
import { chromium } from "playwright";
import { pathToFileURL } from "url";
import path from "path";

const scenarioFile = process.argv[2];
if (!scenarioFile) {
  console.error("Usage: node run-qa.mjs <scenario.mjs>");
  process.exit(1);
}

const scenarioPath = path.resolve(scenarioFile);
const scenario = await import(pathToFileURL(scenarioPath).href);

const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});

try {
  await page.goto("http://localhost:5173/", { waitUntil: "networkidle" });
  const result = await scenario.default(page, { errors });
  console.log(JSON.stringify(result, null, 2));
} catch (e) {
  console.error("SCENARIO ERROR:", String(e).slice(0, 500));
} finally {
  if (errors.length)
    console.log("CONSOLE/PAGE ERRORS:", JSON.stringify(errors.slice(0, 5)));
  await browser.close();
}
