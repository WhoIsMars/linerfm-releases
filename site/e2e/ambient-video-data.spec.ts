import { test, expect } from "@playwright/test";

// Exercise the real video-control component without downloading or playing any media.
for (const mode of ["saved-data", "slow-3g", "reduced-motion", "fast", "unsupported"] as const) {
  test(`${mode}: poster/manual Play or normal muted autoplay`, async ({ page }) => {
    const mediaRequests: string[] = [];
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ reducedMotion: mode === "reduced-motion" ? "reduce" : "no-preference" });
    await page.route("https://**/*", route => route.abort());
    await page.route(/\.(mp4|webm)(?:\?|$)/, route => {
      mediaRequests.push(route.request().url());
      return route.abort();
    });
    await page.addInitScript(mode => {
      localStorage.setItem("linerfm.tt-consent", "denied");
      localStorage.setItem("linerfm.heycatch-consent-v1", "denied");
      Object.defineProperty(navigator, "connection", { value: mode === "unsupported" ? undefined : {
        saveData: mode === "saved-data", effectiveType: mode === "slow-3g" ? "3g" : "4g",
      }});
      // Synthetic play/pause verifies control logic only, with no decoding or media transfer.
      const playing = new WeakSet<HTMLMediaElement>();
      Object.defineProperty(HTMLMediaElement.prototype, "paused", { get() { return !playing.has(this); }});
      HTMLMediaElement.prototype.play = function() {
        playing.add(this); this.dispatchEvent(new Event("play")); return Promise.resolve();
      };
      HTMLMediaElement.prototype.pause = function() {
        playing.delete(this); this.dispatchEvent(new Event("pause"));
      };
    }, mode);
    await page.goto("/");
    const heroVideo = page.locator("#top .ambient-video video");
    const play = page.locator("#top [data-video-toggle]");
    const auto = mode === "fast" || mode === "unsupported";
    await expect(heroVideo).toHaveAttribute("poster", /hero\.jpg/);
    await expect(heroVideo).toHaveAttribute("preload", "none");
    await expect(heroVideo).toHaveAttribute("muted", "");
    await expect(play).toHaveAttribute("data-video-ready", "");
    await expect(play).toHaveAttribute("aria-label", auto ? /Pause video/ : /Play video/);
    if (!auto) {
      expect(await heroVideo.evaluate((video: HTMLVideoElement) => video.autoplay)).toBe(false);
      expect(mediaRequests).toEqual([]);
    }
    await play.click();
    await expect(play).toHaveAttribute("aria-label", auto ? /Play video/ : /Pause video/);
  });
}
