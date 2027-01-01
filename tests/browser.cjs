const { chromium } = require("@playwright/test"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME ||
      (await (await import("@sparticuz/chromium")).default.executablePath()),
    args: ["--no-sandbox", "--no-proxy-server"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1240, height: 850 },
    });
    page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => console.log(e.message));
    await page.goto("http://127.0.0.1:5000/");
    const click = (t) => page.getByText(t, { exact: true }).first().click(),
      shot = (name) =>
        page.screenshot({
          path: "docs/" + name + ".jpg",
          quality: 60,
          animations: "disabled",
        });
    await shot("home");
    await page.locator('a[href="#Upload"]').first().click();
    await click("Try example");
    await page.locator("#review").waitFor({ state: "attached" });
    await click("Compare a job");
    await click("Calculate match");
    await page.waitForFunction(() =>
      document.querySelector(".score")?.textContent.includes("%"),
    );
    await shot("match");
    await click("Learning plan");
    await page.getByText(/Step 1/).waitFor();
    await page.locator('nav a[href="#Builder"]').click();
    await page.fill("#part1", "Specific engineering summary");
    assert.match(
      await page.innerText("#paper"),
      /Specific engineering summary/,
    );
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      click("DOCX"),
    ]);
    assert.equal(download.suggestedFilename(), "Resume.docx");
    await page.locator('nav a[href="#Upload"]').click();
    await page.setInputFiles(
      "#file",
      await download
        .path()
        .then(async (path) => ({
          name: "resume.docx",
          mimeType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          buffer: require("fs").readFileSync(path),
        })),
    );
    await click("Analyze resume");
    await page.locator("#review").waitFor({ state: "attached" });
    await page.setViewportSize({ width: 390, height: 844 });
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= 390),
    );
    await shot("mobile");
    console.log(
      "PASS guest flow, match, roadmap, editor, DOCX roundtrip, mobile",
    );
  } finally {
    await browser.close();
  }
})();
