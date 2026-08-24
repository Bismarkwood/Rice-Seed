/**
 * Visual review harness.
 *
 * Screenshots the running dev server at the viewports the layout is designed
 * against, so a change can be checked against the reference design rather than
 * assumed correct.
 *
 *   npm run dev                                  # in one terminal
 *   npm run shots                                # desktop
 *   VIEWPORTS=desktop,tablet,mobile npm run shots
 *   FULL=1 VIEWPORTS=mobile npm run shots        # full-page capture
 *   URL='http://localhost:5180/?quality=low' npm run shots
 */
import fs from 'node:fs/promises';
import puppeteer from 'puppeteer';

const URL = process.env.URL || 'http://localhost:5180/';
const OUT = process.env.OUT || (await import('node:os')).tmpdir() + '/seed-atlas-shots';
const WAIT = Number(process.env.WAIT || 15000);

const VIEWPORTS = (process.env.VIEWPORTS || 'desktop').split(',').map((v) => v.trim());
const PRESETS = {
  desktop: { name: 'desktop', width: 1456, height: 1092, dsf: 1.5 },
  wide:    { name: 'wide',    width: 1728, height: 1080, dsf: 1.5 },
  laptop:  { name: 'laptop',  width: 1280, height: 900,  dsf: 1.5 },
  tablet:  { name: 'tablet',  width: 834,  height: 1112, dsf: 2 },
  mobile:  { name: 'mobile',  width: 390,  height: 844,  dsf: 2, mobile: true },
};

await fs.mkdir(OUT, { recursive: true });

const browser = await puppeteer.launch({
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
         '--no-sandbox', '--disable-dev-shm-usage', '--ignore-gpu-blocklist',
         '--force-device-scale-factor=1'],
});

for (const key of VIEWPORTS) {
  const vp = PRESETS[key];
  if (!vp) { console.error('unknown viewport', key); continue; }
  const page = await browser.newPage();
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`[reqfail] ${r.url().slice(-70)} ${r.failure()?.errorText}`));

  await page.setViewport({
    width: vp.width, height: vp.height,
    deviceScaleFactor: vp.dsf,
    hasTouch: !!vp.mobile, isMobile: !!vp.mobile,
  });
  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 90_000 }).catch((e) => logs.push('goto: ' + e.message));
  await new Promise((r) => setTimeout(r, WAIT));

  const path = `${OUT}/app-${vp.name}.png`;
  await page.screenshot({ path, fullPage: process.env.FULL === '1' });
  console.log(`=== ${vp.name} (${vp.width}x${vp.height}) -> ${path}`);
  if (logs.length) console.log(logs.slice(0, 24).map((l) => '  ' + l).join('\n'));
  await page.close();
}

await browser.close();
