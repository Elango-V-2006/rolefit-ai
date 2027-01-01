const { chromium } = require("@playwright/test"),
  assert = require("node:assert/strict"),
  fs = require("fs");
(async () => {
  const root = process.env.RESUMIND_TEST_DIR;
  const { email, password } = JSON.parse(fs.readFileSync(root + "/0"));
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME ||
      (await (await import("@sparticuz/chromium")).default.executablePath()),
    args: ["--no-sandbox"],
    ...(process.env.HTTPS_PROXY
      ? { proxy: { server: process.env.HTTPS_PROXY } }
      : {}),
  });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 950 },
  });
  const click = (t) => page.getByText(t, { exact: true }).first().click(),
    nav = (t) => page.locator('nav a[href="#' + t + '"]').click(),
    fill = (id, v) => page.fill("#" + id, v),
    shot = (n) =>
      page.screenshot({
        path: "docs/" + n + ".jpg",
        animations: "disabled",
        quality: 65,
      });
  page.setDefaultTimeout(65000);
  page.on("pageerror", (e) => console.log("JS", e.name));
  page.on("response", (r) => {
    if (r.status() >= 400)
      console.log("HTTP", r.status(), new URL(r.url()).hostname);
  });
  try {
    await page.goto("https://resumind-ai-elango.vercel.app/#Login", {
      timeout: 45000,
    });
    await page.waitForSelector("#email");
    if (process.env.RESUMIND_CHECK === "recovery") {
      await click("Forgot password?");
      await page.waitForURL("**/#Forgot");
      await fill("email", email);
      const [recovery] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes("/auth/v1/recover") &&
            r.request().method() === "POST",
        ),
        page.locator("#auth .primary").click(),
      ]);
      assert([200, 429].includes(recovery.status()));
      await page.waitForSelector("#auth .primary:disabled");
      await page.reload();
      await page.waitForSelector("#auth .primary:disabled");
      console.log(
        "Recovery HTTP",
        recovery.status(),
        "Cooldown persisted. Check delivery separately.",
      );
      return;
    }
    await shot("auth");
    await fill("email", email);
    await fill("password", password);
    await page.locator("#auth button.primary").click();
    await page.waitForSelector("#period");
    if (process.env.RESUMIND_CHECK === "admin") {
      await nav("Admin");
      await click("Load statistics");
      await page.getByText("Recent audit log").waitFor();
      await page.getByText("Users", { exact: true }).waitFor();
      await page.getByText("View metrics", { exact: false }).first().waitFor();
      await shot("admin");
      await click("Sign out");
      await page.waitForSelector('[href="#Login"]');
      console.log("Admin statistics and audit");
      return;
    }
    console.log("login");
    await page.reload();
    await page.waitForSelector("#period");
    console.log("persist");
    await nav("Upload");
    await page.setInputFiles("#file", {
      name: "example.pdf",
      mimeType: "application/pdf",
      buffer: fs.readFileSync(root + "/example.pdf"),
    });
    await click("Analyze resume");
    await page.waitForSelector("#review", { state: "attached" });
    await shot("analysis");
    await click("Save report");
    await page.getByText("Report saved privately.").waitFor();
    console.log("private save");
    await click("Ask Gemini for a review");
    await page.waitForFunction(
      () => document.querySelector("#review")?.textContent.length > 20,
    );
    console.log("review");
    await click("Compare a job");
    await fill("role", "Embedded engineer");
    await fill(
      "job",
      "Design and test Arduino sensor networks using Python and SPI. Bachelor degree required.",
    );
    await click("Calculate match");
    await page.waitForSelector(".score");
    await shot("match");
    await click("Save report");
    await page.getByText("Report saved privately.").waitFor();
    console.log("saved match");
    await click("Learning plan");
    await shot("gaps");
    await nav("Builder");
    await fill("version", "Sensor engineer");
    await fill("part0", "Sample Candidate · தமிழ்");
    await click("Save version");
    await page.getByText("Version saved").waitFor();
    console.log("version");
    await page.locator('[data-act="restore:0"]').click();
    assert.match(await page.inputValue("#part0"), /தமிழ்/);
    const [word] = await Promise.all([
      page.waitForEvent("download"),
      click("DOCX"),
    ]);
    await word.saveAs(root + "/result.docx");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      click("Download PDF"),
    ]);
    assert.match(download.suggestedFilename(), /pdf$/);
    await download.saveAs(root + "/result.pdf");
    console.log("pdf");
    await nav("Tracker");
    await fill("co", "Example Sensors");
    await fill("titleField", "Junior Engineer");
    await page.selectOption("#status", "Applied");
    await click("Add application");
    await page.waitForSelector('[data-act="edit:0"]');
    await click("Edit");
    await page.selectOption("#status", "Assessment");
    await click("Update application");
    await page.getByText("Assessment · Undated").first().waitFor();
    await shot("tracker");
    console.log("tracker");
    await nav("Interview");
    await click("Generate question");
    await page.waitForSelector("#answer");
    await fill(
      "answer",
      "I would first check the sensor supply and wiring, verify the baud rate and capture readings with a Python logger. I would compare the samples with a known reference.",
    );
    await click("Evaluate answer");
    await page.waitForSelector('[data-act="dropSession:0"]');
    await page
      .getByText(/Score:/i)
      .first()
      .waitFor();
    await shot("interview");
    console.log("interview");
    await nav("Assistant");
    await click("New conversation");
    await fill(
      "prompt",
      "What should I study next for embedded software roles?",
    );
    await click("Send");
    await page
      .getByText(/Gemini ·/)
      .first()
      .waitFor();
    await shot("assistant");
    console.log("chat");
    await nav("Dashboard");
    await click("Refresh");
    await page.getByRole("button", { name: "Refresh", exact: true }).waitFor();
    await page.getByText("Example Sensors · Assessment").first().waitFor();
    await page.waitForSelector('[data-act="matchview:0"]');
    for (const width of [390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 920 });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (width === 390) await shot("mobile");
    }
    await shot("dashboard");
    for (const period of ["Today", "7 days", "30 days", "90 days"]) {
      await page.selectOption("#period", period);
      await page.waitForSelector('[data-act="matchview:0"]');
      assert(await page.getByText("Weekly activity", { exact: true }).count());
    }
    await page.selectOption("#period", "Custom");
    await fill("startDay", "2000-01-01");
    await fill("endDay", "2000-02-01");
    await click("Apply filters");
    await page.getByText("No activity in this period.").waitFor();
    await page.selectOption("#period", "All time");
    await fill("dashQuery", "Example Sensors");
    await click("Apply filters");
    const [summary] = await Promise.all([
      page.waitForEvent("download"),
      click("Export JSON"),
    ]);
    const stats = JSON.parse(fs.readFileSync(await summary.path())).stats;
    assert(stats.Applications >= 1 && stats.Analyses === 0);
    await fill("dashQuery", "");
    await click("Apply filters");
    await page.locator('[data-act="matchview:0"]').click();
    await page.waitForURL("**/#Match");
    await page.waitForSelector(".score");
    console.log("dashboard filters and match reopened");
    await click("Sign out");
    await page.waitForSelector('[href="#Login"]');
    await click("Log in");
    await fill("email", email);
    await fill("password", password);
    await page.locator("#auth button.primary").click();
    await page.waitForSelector("#period");
    await nav("Tracker");
    await page.waitForSelector('[data-act="edit:0"]');
    await nav("Assistant");
    await page
      .getByText(/Gemini ·/)
      .first()
      .waitFor();
    await nav("Interview");
    await page.waitForSelector('[data-act="dropSession:0"]');
    console.log("relogin");
  } catch (e) {
    console.log(
      e.name,
      e.message.split("\n")[0].split("?")[0].slice(0, 120),
      await page
        .locator("#notice")
        .textContent({ timeout: 1000 })
        .catch(() => ""),
    );
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
