import { test, expect } from "@playwright/test";

// Hero and #download as a visitor from the social videos sees them: on a phone, where the app
// cannot be installed, and on a computer, where it can.
const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const MAC_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const PHONE_LINE = "LinerFM runs on Mac and Windows. Email yourself the link to open on your computer.";
const PROMISE = "Your desktop plays the song you're on.";

test.beforeEach(async ({ page }) => {
  // Nothing leaves the test: no stats worker, no GitHub API.
  await page.route("**/linerfm-site-stats.piccoletto.workers.dev/**", (r) => r.fulfill({ status: 204 }));
  await page.route("**/api.github.com/**", (r) => r.fulfill({ status: 503 }));
});

// Una sola immagine dappertutto (bio, primo fotogramma dei video, sito): il desktop che diventa la canzone.
test("the title is the one promise, shown by the live desktop footage", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(PROMISE);
  const hero = page.locator("#top");
  // 24/10/2026: la ripresa vera del telefono dell'owner al posto della clip resa dalla UI
  await expect(hero.locator("video[src$='media/hero-proof-2026-12-31.mp4']")).toHaveCount(1);
  // dalla 1.1.0 il desktop dal vivo c'e' anche su Windows: il sito lo dice dove lo mostra
  await expect(hero.getByText("Real recordings", { exact: false })).toBeVisible();
});

// Dalla 1.1.0 Windows ha notch (come striscia in alto), screensaver e desktop dal vivo:
// nessuna pagina deve piu' dirli solo Mac.
for (const path of ["/", "/windows"]) {
  test(`${path} no longer says the notch, screensaver or live desktop are Mac only`, async ({ page }) => {
    await page.goto(path);
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/Mac only/i);
  });
}

test("the live desktop footage is shown once, in the hero", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("video[src$='media/hero-proof-2026-12-31.mp4']")).toHaveCount(1);
});

test.describe("on a phone (375 px, iPhone)", () => {
  test.use({ viewport: { width: 375, height: 667 }, userAgent: IPHONE_UA, isMobile: true, hasTouch: true });

  test("says it is a computer app in the first screen, and keeps Email link and Buy", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-28T12:00:00Z")); // Regular price before the offer.
    await page.goto("/");
    const hero = page.locator("#top");
    const line = hero.getByText(PHONE_LINE);
    await expect(line).toBeVisible();
    const box = (await line.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(667);
    await expect(hero.getByRole("link", { name: "Email demo link · To Mac or PC", exact: true })).toBeVisible();
    await expect(hero.getByRole("link", { name: "Buy · €13.49" })).toBeVisible();
  });

  test("#download shows the installers and the first launch steps, as on a computer", async ({ page }) => {
    await page.goto("/#download");
    const dl = page.locator("#download");
    await dl.locator("#setup-guide summary").click();
    await expect(dl.locator("#setup-guide")).toHaveAttribute("open", "");
    await expect(dl.getByText("First launch on macOS")).toBeVisible();
    await expect(dl.getByText("First launch on Windows")).toBeVisible();
    await expect(dl.getByText("Not sure? Apple menu", { exact: false })).toBeVisible();
  });

  // 21/10 il campo email aveva preso il posto dei download; dal 25/10 torna (richiesta dell'owner)
  // ma solo in #download, sopra i pulsanti: il primo schermo non chiede email (e2e/lead-form.spec.ts).
  test("the first screen asks for no email", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#top").getByRole("textbox", { name: "Your email" })).toHaveCount(0);
  });

  test("no element is wider than the screen", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("on a desktop (1280 px, Mac)", () => {
  test.use({ viewport: { width: 1280, height: 800 }, userAgent: MAC_UA });

  // Conversione 21/10: il pulsante "Try free" mandava 9.105 px piu' in basso, dove i pulsanti
  // compaiono dopo un caricamento. Ora il pulsante dell'hero scarica la build di questo computer.
  test("the hero keeps the secondary Mac installer direct, without the phone line", async ({ page }) => {
    await page.route("**/api.github.com/**", (r) => r.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({ tag_name: "v1.1.1", html_url: "https://github.com/WhoIsMars/linerfm-releases/releases/tag/v1.1.1", assets: [
        { name: "LinerFM_1.1.1_aarch64.dmg", size: 34700000, browser_download_url: "https://example.test/LinerFM_1.1.1_aarch64.dmg" },
        { name: "LinerFM_1.1.1_x64.dmg", size: 38000000, browser_download_url: "https://example.test/LinerFM_1.1.1_x64.dmg" },
        { name: "LinerFM_1.1.1_x64-setup.exe", size: 31400000, browser_download_url: "https://example.test/LinerFM_1.1.1_x64-setup.exe" },
      ] }),
    }));
    await page.clock.setFixedTime(new Date("2026-12-28T12:00:00Z")); // Regular price before the offer.
    await page.goto("/");
    const hero = page.locator("#top");
    const main = hero.getByRole("link", { name: /Try the 3-minute demo · Mac/ });
    await expect(main).toBeVisible();
    await expect(main).toHaveAttribute("href", /aarch64\.dmg$/);
    await expect(main).not.toContainText("free");
    await expect(hero.getByRole("link", { name: "Intel Mac" })).toHaveAttribute("href", /x64\.dmg$/);
    await expect(hero.getByRole("link", { name: "Windows", exact: true })).toHaveAttribute("href", "https://apps.microsoft.com/detail/9NZ88VX8KH51");
    await expect(hero.getByRole("link", { name: "Windows .exe installer" })).toHaveAttribute("href", /setup\.exe$/);
    await expect(hero.getByRole("link", { name: "Buy · €13.49" })).toBeVisible();
    await expect(hero.getByRole("link", { name: "Download", exact: true })).toBeHidden();
    await expect(hero.getByText(PHONE_LINE)).toBeHidden();
  });

  test("while GitHub is unreachable the hero still offers a download", async ({ page }) => {
    await page.goto("/");
    const hero = page.locator("#top");
    await expect(hero.getByRole("link", { name: /Download/ })).toBeVisible();
    await expect(hero.getByRole("link", { name: /Download/ })).toHaveAttribute("href", /github\.com/);
  });

  test("#download keeps the installers' place and both first launch guides", async ({ page }) => {
    await page.goto("/#download");
    const dl = page.locator("#download");
    await dl.locator("#setup-guide summary").click();
    await expect(dl.locator("#setup-guide")).toHaveAttribute("open", "");
    await expect(dl.getByText("First launch on macOS")).toBeVisible();
    await expect(dl.getByText("First launch on Windows")).toBeVisible();
    await expect(dl.getByText("Not sure? Apple menu", { exact: false })).toBeVisible();
  });
});

// Ogni Buy porta all'ordine Stripe (via /buy del worker) il canale della visita: senza, una vendita non dice da dove arriva.
// Playwright non viene contato (navigator.webdriver), quindi qui il canale è "direct".
test("every Buy link passes the visit's channel to the checkout", async ({ page }) => {
  await page.goto("/?src=reddit-macapps");
  const links = page.locator("a.lemonsqueezy-button");
  expect(await links.count()).toBeGreaterThan(0);
  for (const href of await links.evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href))) {
    const q = new URL(href).searchParams;
    expect(q.get("checkout[custom][src]")).toBe("direct");
    expect(new URL(href).href.split("?")[0]).toBe("https://linerfm-license.piccoletto.workers.dev/buy");
  }
});

test("a Buy link carries the channel remembered for the tab", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("lfm_src", "reddit-macapps"));
  await page.goto("/");
  const href = await page.locator("#top a.lemonsqueezy-button").first().getAttribute("href");
  expect(new URL(href!).searchParams.get("checkout[custom][src]")).toBe("reddit-macapps");
});

// 23/10: "nel sito mancano i social, specialmente discord" (owner). Discord nella barra, i cinque
// profili sotto l'hero e nel footer: chi arriva da un reel deve trovare la community senza cercarla.
test.describe("social links", () => {
  const SOCIAL = {
    Discord: "https://discord.gg/vhU22mKHAr",
    TikTok: "https://www.tiktok.com/@liner_fm",
    Instagram: "https://www.instagram.com/linerfm/",
    YouTube: "https://www.youtube.com/@liner_fm",
    X: "https://x.com/Liner_FM",
  };

  test("the nav links to Discord on a desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.locator("header nav").getByRole("link", { name: "Discord" })).toHaveAttribute("href", SOCIAL.Discord);
  });

  test("the hero and the footer list the five profiles", async ({ page }) => {
    await page.goto("/");
    for (const [name, href] of Object.entries(SOCIAL)) {
      await expect(page.locator("#top").getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
      await expect(page.locator("footer").getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
    }
  });

  test("the social row fits a phone", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");
    await expect(page.locator("#top").getByRole("link", { name: "Discord", exact: true })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
