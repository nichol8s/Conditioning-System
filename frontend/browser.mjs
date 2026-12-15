import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.setDefaultTimeout(25000);
let frames = 0;
p.on("pageerror", (e) => console.log("ERROR", e.message));
p.on("console", (m) => {
  if (m.type() === "error") console.log(m.text().slice(0, 160));
});
p.on("response", (r) => {
  if (r.status() >= 400) console.log(r.status(), r.url());
});
p.on("websocket", (ws) =>
  ws.on("framereceived", (e) => {
    if (String(e.payload).includes("telemetry_frame")) frames++;
  }),
);
const wait = (t) => p.waitForTimeout(t),
  shot = async (n) => {
    await wait(750);
    await p.screenshot({
      path: "../docs/screenshots/" + n + ".png",
      timeout: 20000,
    });
    console.log(n);
  },
  go = async (path) => {
    await p.goto("http://127.0.0.1:5173" + path);
    await wait(900);
  },
  btn = (name) => p.getByRole("button", { name, exact: true }),
  select = (name, v) => p.getByLabel(name, { exact: true }).selectOption(v);
await p.addInitScript(() => {
  const original = WebGL2RenderingContext.prototype.drawElements;
  window.draws = 0;
  WebGL2RenderingContext.prototype.drawElements = function (...args) {
    window.draws++;
    return original.apply(this, args);
  };
});
try {
  await go("/");
  await p.waitForSelector("canvas");
  await wait(1800);
  console.log(
    await p.evaluate(async () => {
      await document.fonts.ready;
      return ["h1", "nav", "small"].map((s) => {
        let el = getComputedStyle(document.querySelector(s));
        return [
          el.fontFamily,
          document.fonts.check(
            el.fontWeight + " 16px " + el.fontFamily.split(",")[0],
          ),
        ];
      });
    }),
  );
  await shot("homepage");
  console.log(
    "WebGL frames",
    await p.evaluate(
      () =>
        new Promise((resolve) => {
          let draws = window.draws,
            frames = 0,
            start = performance.now();
          function check(t) {
            if (draws !== window.draws) frames++;
            draws = window.draws;
            if (t - start > 3000) resolve((frames * 1000) / (t - start));
            else requestAnimationFrame(check);
          }
          requestAnimationFrame(check);
        }),
    ),
  );
  console.log(
    "fps",
    await p.evaluate(
      () =>
        new Promise((done) => {
          let t = performance.now(),
            n = 0;
          function run() {
            n++;
            if (performance.now() - t > 2000)
              done((n * 1000) / (performance.now() - t));
            else requestAnimationFrame(run);
          }
          run();
        }),
    ),
  );
  for (const width of [1920, 1280, 1024, 768, 390, 1440]) {
    await p.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await wait(350);
    console.log(width, await p.evaluate(() => document.body.scrollWidth));
    if (width === 390) await shot("mobile");
  }
  await btn("Cutaway").click();
  await shot("cutaway");
  await p.getByText("Explore technology").click();
  await shot("technology");
  await p.getByText("Launch Studio", { exact: true }).click();
  await p.getByText("Machine overview").waitFor();
  await wait(1000);
  await shot("studio");
  if (process.argv.includes("--preview")) process.exitCode = 0;
  else {
    const assets = await (
      await p.request.get("http://127.0.0.1:5173/api/v1/assets")
    ).json();
    assert(
      assets.every((a) => a.asset_code === "DEMO-SPINDLE-01"),
      "Use an isolated demo database",
    );
    if (await btn("Create Simulated Demo Asset").count())
      await btn("Create Simulated Demo Asset").click();
    await wait(900);
    await p.getByText("Explore Simulation", { exact: true }).first().click();
    await btn("Start").click();
    await btn("Pause").waitFor();
    await wait(2400);
    const stage = p.locator(".lab canvas");
    await stage.evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" }),
    );
    await shot("simulation");
    await stage.click();
    console.log(
      "raycast",
      await p.getByLabel("Component", { exact: true }).inputValue(),
    );
    for (const name of ["Front", "Side", "Top", "Isometric"])
      await select("Camera", name);
    await btn("Fullscreen").click();
    await wait(300);
    assert(await p.evaluate(() => !!document.fullscreenElement));
    await btn("Fullscreen").click();
    await wait(300);
    const r = await stage.boundingBox(),
      x = r.x + r.width / 2,
      y = r.y + r.height / 2;
    for (const button of ["left", "right"]) {
      await p.mouse.move(x, y);
      await p.mouse.down({ button });
      await p.mouse.move(x + 80, y + 30, { steps: 6 });
      await p.mouse.up({ button });
    }
    await p.mouse.wheel(0, 150);
    await btn("Reset camera").click();
    await select("Component", "Bearing");
    await btn("Explode").click();
    await wait(900);
    await shot("exploded");
    await btn("Focus").click();
    await shot("inspection");
    await btn("Reassemble").click();
    await btn("Reset camera").click();
    for (const v of ["Wireframe", "Transparent", "Cutaway", "Thermal"]) {
      await select("Render mode", v);
      await wait(400);
    }
    await shot("thermal");
    await select("Quality", "Low");
    await btn("Pause").click();
    await btn("Resume").click();
    await p.locator("input[type=number]").first().fill("2100");
    await btn("Bearing Fault").click();
    await wait(2700);
    console.log(
      "frames",
      frames,
      await p
        .locator("main")
        .innerText()
        .then((s) => s.slice(-1400)),
    );
    assert(frames > 0);
    await p.reload();
    await btn("Pause").waitFor();
    await wait(1100);
    await p
      .locator("main")
      .getByText(/FFT Spectrum/)
      .first()
      .scrollIntoViewIfNeeded();
    await shot("signals");
    await go("/studio/signals");
    await select("Signal axis", "y");
    await select("Window function", "hamming");
    await btn("Analyze current frame").click();
    await btn("Return to stream").waitFor();
    await go("/studio/simulation");
    await btn("Sensor Disconnection").click();
    await p
      .getByText(/Sensor disconnected/)
      .first()
      .waitFor();
    await btn("Bearing Fault").click();
    await wait(1700);
    await btn("Stop").click();
    await btn("Start").waitFor();
    await wait(700);
    for (const route of ["alerts", "monitoring", "vision", "assistant"]) {
      await go("/studio/" + route);
      if (route === "assistant") {
        await p.getByRole("checkbox").uncheck();
        await p.getByText("Explain the latest FFT analysis.").click();
        await p
          .getByText(/Dominant Freq=/)
          .first()
          .waitFor();
        await wait(300);
        console.log((await p.locator("main").innerText()).slice(-950));
      }
      if (route === "assistant")
        await p
          .getByText(/Dominant Freq=/)
          .first()
          .scrollIntoViewIfNeeded();
      await shot(route);
    }
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.setViewportSize({ width: 390, height: 844 });
    for (const path of [
      "",
      "/simulation",
      "/monitoring",
      "/vision",
      "/assistant",
      "/assets",
      "/thermal",
      "/maintenance",
      "/models",
      "/reports",
      "/settings",
      "/replay",
      "/alerts",
      "/signals",
      "/digital-twin",
    ]) {
      await go("/studio" + path);
      console.log(
        path,
        await p.evaluate(() => [
          document.body.scrollWidth,
          document.querySelector("h1")?.innerText,
        ]),
      );
      if (path === "/simulation") {
        await p.getByText(/Motion reduced/).waitFor();
        await p
          .locator(".lab")
          .evaluate((e) =>
            e.scrollIntoView({ block: "center", behavior: "instant" }),
          );
        await shot("mobile-lab");
      }
    }
    await p.getByLabel("VERTEX Home", { exact: true }).click();
    await p.waitForSelector("canvas");
    await p.addInitScript(() => {
      window.WebGL2RenderingContext = undefined;
    });
    await go("/studio/simulation");
    await select("Component", "Bearing");
    await p.getByText(/Supports the shaft/).waitFor();
    await shot("fallback");
  }
} finally {
  await b.close();
}
