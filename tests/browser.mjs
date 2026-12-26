import { chromium } from "playwright-core";
import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  define: { "import.meta.env.VITE_GOOGLE_CLIENT_ID": JSON.stringify("test") },
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/microsoft-edge",
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://accounts.google.com/**", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.google={accounts:{oauth2:{initTokenClient:({callback})=>({requestAccessToken:()=>callback({access_token:'mock'})}),hasGrantedAllScopes:()=>true}}}`,
    }),
  );
  const writes = [];
  await page.route("https://youtube.googleapis.com/**", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      writes.push(req.postDataJSON());
      return route.fulfill({ json: { id: "123" } });
    }
    return route.fulfill({
      json: {
        items: req.url().includes("/search?")
          ? [{ id: { videoId: "vid" } }]
          : [],
      },
    });
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.getByRole("button", { name: "How it works" }).click();
  await page.keyboard.press("Escape");
  await page.getByText("Try a sample").click();
  await page.getByText("Choose your CSV").click();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "/tmp/mobile.png", fullPage: true });
  const upload = (buffer) =>
    page
      .locator("input[type=file]")
      .setInputFiles({
        name: "Songs.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(buffer),
      });
  await upload("invalid");
  await page.getByRole("alert").waitFor();
  await upload("Track Name,Artist Name(s)\nA,B\nC,D");
  await page.waitForFunction(() => window.google);
  await page.getByText("Sign in with Google & transfer").click();
  await page.getByText("Transfer summary").waitFor();
  await page.getByText(/1 added · 1 already present/).waitFor();
  assert.equal(writes.length, 2);
  assert.equal(writes[0].status.privacyStatus, "private");
  assert.equal(writes[1].snippet.playlistId, "123");
  assert.deepEqual(errors, []);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
} finally {
  await browser.close();
  await server.close();
}
