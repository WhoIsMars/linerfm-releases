import { test, expect } from "@playwright/test";

// 02/11/2026, testi approvati dall'owner. La firma viene da codesign sui .dmg della 1.4.2
// (Authority=LinerFM Self Signed), l'eccezione sull'audio da src-tauri/src/transcribe.rs e dalla card `local`.
test.beforeEach(async ({ page }) => {
  await page.route("**/linerfm-site-stats.piccoletto.workers.dev/**", (r) => r.fulfill({ status: 204 }));
});

const textOf = async (page: import("@playwright/test").Page) =>
  (await page.locator("body").evaluate((b) => b.textContent ?? "")).replace(/\s+/g, " ");

test("the home says how the Mac app is signed and what leaves the computer", async ({ page }) => {
  await page.goto("/");
  const text = await textOf(page);
  expect(text).toContain("It's signed with my own self-signed certificate, not an Apple one; the install steps are right below.");
  expect(text).toContain("we don't keep your listening history. The privacy policy lists the services that receive song names to find lyrics and covers.");
  expect(text).toContain("Runs on your computer: no account, and we don't keep your listening history.");
  expect(text).toContain("Our server checks your license (or a trial started before 19 November 2026) and writes lyrics no archive has, and the privacy policy lists what it receives and keeps.");
  for (const old of ["signed ad-hoc", "nothing you listen to sent to a server", "what you listen to stays there", "stores nothing on any server", "runs entirely on your computer", "listening history stays"]) {
    expect(text, old).not.toContain(old);
  }
  await expect(page.locator("#pricing").getByRole("link", { name: "The privacy policy" })).toHaveAttribute("href", "/privacy/#song-details");
});

test("the audio exception link lands on the privacy section that explains it", async ({ page }) => {
  await page.goto("/privacy/#lyrics-from-audio");
  await expect(page.locator("#lyrics-from-audio").getByRole("heading", { level: 2 })).toHaveText("Lyrics written from the audio");
});

// 27/12/2026: titolo e artista vanno a LRCLIB, YouTube Music, Spotify e Apple (lyrics.py, apple_art.rs,
// apple_store.py), a Discord (presence.rs, acceso di serie) e, nel log allegato, a noi (feedback.rs).
test("the privacy page names every service that receives song names", async ({ page }) => {
  await page.goto("/privacy/");
  const s = (await page.locator("#song-details").innerText()).replace(/\s+/g, " ");
  for (const who of ["LRCLIB", "YouTube Music", "Spotify", "iTunes Search", "Discord presence", "Last.fm", "Groq", "diagnostic log", "Claude or ChatGPT"]) {
    expect(s, who).toContain(who);
  }
  expect(await textOf(page)).not.toContain("never leave your machine");
});

test("the lyrics page no longer says there is no server", async ({ page }) => {
  await page.goto("/lyrics/");
  const text = await textOf(page);
  expect(text).toContain("No account: LinerFM runs on your computer.");
  expect(text).not.toContain("no server");
});

test("the Boring Notch page no longer says nothing leaves the computer", async ({ page }) => {
  await page.goto("/vs/boring-notch/");
  const text = await textOf(page);
  expect(text).toContain("no account, and we don't keep your listening history.");
  expect(text).not.toContain("never leaves it");
});

test("the cookie banner no longer says the app is 100% local", async ({ page }) => {
  await page.goto("/");
  const text = await textOf(page);
  expect(text.match(/Your choice here doesn't change what the app sends\./g)).toHaveLength(2);
  expect(text).not.toContain("100% local");
});
