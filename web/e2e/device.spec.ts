import { expect, test as base, type Browser, type Page } from '@playwright/test';
import { closeSettings, flyNow, mapOrMapButton, openMenu, test as hosted } from './fixtures';

const DEVICE = 'http://localhost:18780';
const SILENT = 'http://localhost:18788';
const FIGHT = 'http://localhost:18789';
const UPLINKED = 'http://localhost:18792';
const TAILNET = 'http://localhost:18793';
const TAILNET_NO_APP = 'http://localhost:18794';
const TAILNET_NO_DEVICE = 'http://localhost:18795';
const NOBODY_SECURE = 'https://localhost:18796';
const DETECTING_PORT = 18797;
const DETECTING = `http://localhost:${DETECTING_PORT}`;
const SERVICED = 'http://localhost:18798';
const UPGRADING = 'localhost:18786';
const SECURE = 'localhost:18785';
const PLAIN_UPGRADING = 'http://aircast-device.test:18786';
const SBS1 = 30003;
const UPLOADS = 18782;

type Stats = { uploads: string[]; firmware: number[]; relays: string[]; store: string; tcpHeartbeats: number; tracks: string[]; secure: string[] };

const stats = async (): Promise<Stats> => (await fetch(`${DEVICE}/stats`)).json() as Promise<Stats>;

const test = base.extend<{ deviceAt: string; device: Page }>({
  deviceAt: [DEVICE, { option: true }],
  device: async ({ page, deviceAt }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addLocatorHandler(page.getByRole('dialog').filter({ hasText: 'did not respond to request for parameters' }), (dialog) => dialog.getByRole('button', { name: 'OK' }).click());
    await page.goto(`${deviceAt}/fly/`);
    await expect(mapOrMapButton(page)).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('button', { name: /Change flight mode/ }).first()).toBeVisible({ timeout: 60_000 });
    await use(page);
    expect(errors, 'uncaught page errors').toEqual([]);
  },
});

const forgetDeviceSettings = async () => {
  await fetch(`${DEVICE}/fly/settings`, { method: 'PUT', body: JSON.stringify({ text: '' }) });
};

test.beforeEach(forgetDeviceSettings);
hosted.beforeEach(forgetDeviceSettings);

const settingsPage = async (page: Page, tab: string, name: RegExp) => {
  await openMenu(page, 'Settings');
  await page.getByRole('tablist').getByRole('tab', { name: tab }).click();
  const row = page.getByRole('button', { name }).first();
  await expect(async () => {
    if (await row.isVisible()) await row.click();
    await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
};

const transmissionTab = async (page: Page) => {
  await openMenu(page, 'Settings');
  await page.getByRole('tablist').getByRole('tab', { name: 'Transmission' }).click();
};

const typeSetting = async (page: Page, label: string, value: string) => {
  const field = page.getByRole('textbox', { name: label });
  await field.fill(value);
  await field.press('Enter');
};

test('a device page reads an ADS-B server on its network through the device', async ({ device }) => {
  await openMenu(device, 'Settings');
  await device.getByPlaceholder('Search settings').fill('ADS-B');
  await device.getByRole('switch', { name: 'Show nearby aircraft (ADS-B)' }).click();
  await expect.poll(async () => (await stats()).relays.some((query) => query.includes(`tcp=127.0.0.1%3A${SBS1}`)), { timeout: 30_000 }).toBe(true);
  await expect(device.getByText(/ADSB Server Error/)).toHaveCount(0);
});

test('a device page uploads a PX4 log kept on the device to a server without CORS', async ({ device }) => {
  await fetch(`${DEVICE}/fly/files/Aircast/Logs/001-2026-10-18-03-00-00-000.ulg`, { method: 'PUT', body: 'ULog-e2e' });
  await settingsPage(device, 'General', /^PX4 log transfer/);
  await typeSetting(device, 'Email Address', 'pilot@example.com');
  await typeSetting(device, 'Upload URL', `http://127.0.0.1:${UPLOADS}/upload`);
  await device.getByRole('checkbox', { name: '001-2026-10-18-03-00-00-000' }).check();
  await device.getByRole('button', { name: 'Upload…' }).click();
  await device.getByRole('dialog').getByRole('button', { name: 'Ok', exact: true }).click();
  await expect.poll(async () => (await stats()).uploads.find((sent) => sent.includes('ULog-e2e')) ?? '', { timeout: 60_000 }).toContain('filename="001-2026-10-18-03-00-00-000.ulg"');
  await expect(device.getByText('Uploaded')).toBeVisible({ timeout: 30_000 });
});

test('a device page flashes the flight controller on the device', async ({ device }) => {
  await openMenu(device, 'Analyze');
  await device.getByRole('button', { name: /^Firmware/ }).click();
  await device.getByRole('radio', { name: 'Flight controller on the Aircast device' }).click();
  await device.getByRole('checkbox', { name: 'Advanced settings' }).check();
  await device.getByRole('button', { name: /^Firmware, / }).click();
  await device.getByRole('menuitem', { name: 'A firmware file' }).click();
  const chooser = device.waitForEvent('filechooser');
  await device.getByRole('button', { name: 'Choose file' }).click();
  await (await chooser).setFiles({ name: 'copter.apj', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ board_id: 50, image: 'eJwDAAAAAAE=', image_size: 0 })) });
  await device.getByRole('button', { name: 'Flash', exact: true }).click();
  await expect(device.getByText('Upgrade complete', { exact: true })).toBeVisible({ timeout: 60_000 });
  expect((await stats()).firmware.length).toBeGreaterThan(0);
});

test('a device page reaches a TCP vehicle on its network through the device', async ({ device }) => {
  await settingsPage(device, 'Transmission', /^Links/);
  await device.getByRole('button', { name: 'Add a link' }).click();
  await expect(device.getByRole('button', { name: /^Wi-Fi or network/ })).toBeVisible();
  await device.getByRole('button', { name: /^Connect to an address \(TCP\)/ }).click();
  await device.getByRole('textbox', { name: 'Address', exact: true }).fill('127.0.0.1');
  await device.getByRole('textbox', { name: 'Port' }).fill('18784');
  await device.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect.poll(async () => (await stats()).relays.some((query) => query.includes('tcp=127.0.0.1%3A18784')), { timeout: 30_000 }).toBe(true);
  await expect.poll(async () => (await stats()).tcpHeartbeats, { timeout: 30_000 }).toBeGreaterThan(0);
});

test('a device page sends a UDP link to the server still typed on its form', async ({ device }) => {
  await settingsPage(device, 'Transmission', /^Links/);
  await device.getByRole('button', { name: 'Add a link' }).click();
  await device.getByRole('button', { name: /^Wi-Fi or network/ }).click();
  await device.getByRole('textbox', { name: 'Listening port' }).fill('18791');
  await device.getByRole('textbox', { name: 'Server address' }).fill('127.0.0.1:18783');
  await device.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect.poll(async () => (await stats()).relays.some((query) => query.includes('udp=18791&to=127.0.0.1%3A18783')), { timeout: 30_000 }).toBe(true);
});

test.describe('an aircraft whose device detects objects', () => {
  test.use({ deviceAt: DETECTING });

  test('a device page draws what the device detects on its camera', async ({ device }) => {
    await device.evaluate(async ([module, port]) => {
      const { Qgc } = (await import(module)) as { Qgc: { set: (path: string, value: unknown) => Promise<unknown> } };
      await Qgc.set('settings.appSettings.detectionsHttpPort', port);
    }, ['/src/bridge/Qgc.ts', DETECTING_PORT] as const);
    await expect(device.locator('svg rect').first(), 'the detection box, drawn before any tracked box another test left on the shared device').toBeVisible({ timeout: 60_000 });
  });

  test('a device page tracks what the pilot boxes with the device tracker', async ({ device }) => {
    await device.evaluate(async ([module, port]) => {
      const { Qgc } = (await import(module)) as { Qgc: { set: (path: string, value: unknown) => Promise<unknown> } };
      await Qgc.set('settings.appSettings.detectionsHttpPort', port);
    }, ['/src/bridge/Qgc.ts', DETECTING_PORT] as const);
    const detected = device.locator('svg rect').first();
    await expect(detected).toBeVisible({ timeout: 60_000 });
    await device.evaluate(async (module) => {
      const { Qgc } = (await import(module)) as { Qgc: { set: (path: string, value: unknown) => Promise<unknown> } };
      await Qgc.set('vehicle.cameraManager.currentCameraInstance.trackingEnabled', true);
    }, '/src/bridge/Qgc.ts');
    await flyNow(device);
    const at = await detected.boundingBox();
    if (at === null) throw new Error('the detection is not on screen');
    const touchAction = () => device.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y) ?? document.body).touchAction, [at.x + 2, at.y + 20] as const);
    await expect.poll(touchAction, { message: 'the picture takes the drag once tracking is on' }).toBe('none');
    await device.mouse.move(at.x + 2, at.y + 20);
    await device.mouse.down();
    await device.mouse.move(at.x + 30, at.y + 46, { steps: 5 });
    await device.mouse.up();
    await expect.poll(async () => (await stats()).tracks.find((sent) => sent.startsWith('PUT /api/v1/extensions/@acme/kite/cameras/e2e/track/visual')) ?? '', { timeout: 30_000 }).toMatch(/"w":0\.\d+/);
    await expect(device.getByText('car 90%')).toBeVisible();
  });
});

const opensOnTheDevice = async (page: Page, url: string, open: () => Promise<void>) => {
  const popup = page.waitForEvent('popup');
  await open();
  expect((await popup).url()).toBe(url);
};

test('device trouble shows in the fly view and opens the device in the browser', async ({ device }) => {
  await opensOnTheDevice(device, `${DEVICE}/`, () => device.getByRole('button', { name: 'e2e-device: No camera yet' }).click());
});

test('settings hold no device pages, and an app the device served has no address to ask for', async ({ device }) => {
  await transmissionTab(device);
  await expect(device.getByRole('tablist').getByRole('tab', { name: /device/i })).toHaveCount(0);
  await expect(device.getByRole('button', { name: /^Links/ })).toBeVisible();
  await expect(device.getByRole('textbox', { name: 'Aircast device address' })).toHaveCount(0);
});

test.describe('an aircraft that names its uplink', () => {
  test.use({ deviceAt: UPLINKED });

  test('the link cell names the uplink in use and its sheet lists every switch, newest first, with no modem rows when there is no modem', async ({ device }) => {
    await flyNow(device);
    await openMenu(device, 'All status');
    const cell = device.getByRole('button', { name: 'Starlink', exact: true });
    await expect(cell).toBeVisible({ timeout: 60_000 });
    await cell.click();
    const sheet = device.getByRole('dialog').filter({ hasText: 'Aircraft link' });
    await expect(sheet.getByText(/^Uplink:\s+Starlink$/)).toBeVisible();
    await expect(sheet.getByText(/→/)).toHaveText([/^\d\d:\d\d:\d\d\s+LTE → Starlink$/, /^\d\d:\d\d:\d\d\s+Wi-Fi → LTE$/]);
    await expect(sheet.getByText(/^(Signal|Network|Modem|Video bitrate):/), 'the aircraft sent no modem report').toHaveCount(0);
    await expect(sheet.getByText(/up to the last hour$/)).toHaveCount(0);
  });
});

test('a device page offers its synthetic view on every visit, even after it was removed', async ({ device }) => {
  const offered = async () => {
    await device.getByRole('button', { name: /^Cameras, showing/ }).click();
    await expect(device.getByRole('menuitem', { name: /Synthetic view/ })).toBeVisible();
    await device.keyboard.press('Escape');
  };
  await device.addLocatorHandler(device.getByRole('dialog').filter({ hasText: /transfer failed|did not take the go-to point/ }), (dialog) => dialog.getByRole('button', { name: 'OK' }).click());
  await offered();
  const sources = device.getByRole('button', { name: /^Video sources/ });
  const synthetic = device.getByRole('button', { name: /Synthetic view/ });
  await openMenu(device, 'Settings');
  await device.getByRole('tablist').getByRole('tab', { name: 'Camera' }).click();
  await expect(async () => {
    if (await sources.isVisible()) await sources.click();
    if (await synthetic.isVisible()) await synthetic.click();
    const remove = device.getByRole('button', { name: 'Remove' });
    if (await remove.isVisible()) await remove.click();
    await expect(device.getByRole('button', { name: 'Add a video source' })).toBeVisible({ timeout: 2_000 });
    await expect(synthetic).toHaveCount(0);
  }).toPass({ timeout: 45_000 });
  await closeSettings(device);
  await device.reload();
  await offered();
});

hosted('an app served elsewhere connects to a device by its address and remembers it until let go, without asking to stay while its aircraft is connected', async ({ app }) => {
  await transmissionTab(app);
  const address = app.getByRole('textbox', { name: 'Aircast device address' });
  const connect = app.getByRole('button', { name: 'Connect', exact: true });
  await address.fill('localhost:1');
  await connect.click();
  await expect(app.getByText(/^localhost:1 did not answer as an Aircast device/)).toBeVisible({ timeout: 30_000 });
  await address.fill(new URL(DEVICE).host);
  await connect.click();
  await expect(app.getByText(new URL(DEVICE).host, { exact: true })).toBeVisible({ timeout: 30_000 });
  await app.reload();
  await expect(app.getByRole('button', { name: /Change flight mode/ }).first()).toBeVisible({ timeout: 30_000 });
  await transmissionTab(app);
  await expect(app.getByText(new URL(DEVICE).host, { exact: true })).toBeVisible();
  const asked: string[] = [];
  app.on('dialog', (dialog) => {
    asked.push(dialog.type());
    void dialog.accept();
  });
  await Promise.all([app.waitForEvent('load'), app.getByRole('button', { name: 'Disconnect' }).click()]);
  expect(asked, 'prompts before the reload').toEqual([]);
  await transmissionTab(app);
  await expect(app.getByRole('textbox', { name: 'Aircast device address' })).toBeVisible();
});

hosted('an app served elsewhere moves to the https address the device names, so nothing it loads is insecure', async ({ app }) => {
  await transmissionTab(app);
  await app.getByRole('textbox', { name: 'Aircast device address' }).fill(UPGRADING);
  await app.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(app.getByText(SECURE, { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await stats()).secure, { timeout: 30_000 }).toContain('/api/v1/views/aircraft/events');
  await Promise.all([app.waitForEvent('load'), app.getByRole('button', { name: 'Disconnect' }).click()]);
});

const DEVICE_FEED = /\/api\/v1\/views\/aircraft\/events$/;

const turn = (page: Page, state: DocumentVisibilityState) =>
  page.evaluate((visibility) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);

test('a hidden tab lets go of the device feed, which would otherwise use up the connections a new tab needs, and follows it again once shown', async ({ page, device }) => {
  const feed = page.waitForRequest(DEVICE_FEED);
  await device.reload();
  const held = await feed;
  const released = page.waitForEvent('requestfailed', { predicate: (request) => request === held, timeout: 15_000 });
  await turn(device, 'hidden');
  await released;
  const followed = page.waitForRequest(DEVICE_FEED, { timeout: 15_000 });
  await turn(device, 'visible');
  await followed;
});

const handoffPrompt = (page: Page) => page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Connect to this device?' }) });

const passWelcome = (page: Page) =>
  page.addLocatorHandler(page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Welcome to Aircast' }) }), (welcome) => welcome.getByRole('button', { name: 'Continue' }).click());

const flies = async (page: Page, at: string) => {
  await expect(page.getByRole('button', { name: /Change flight mode/ }).first()).toBeVisible({ timeout: 60_000 });
  expect(new URL(page.url()).origin).toBe(at);
};

base('a page opened over the tailnet hands off to the hosted app, which asks once, then flies the device over its https address', async ({ page, baseURL }) => {
  await passWelcome(page);
  await page.goto(`${TAILNET}/fly/`);
  await page.waitForURL(`${baseURL}/**`, { timeout: 30_000 });
  await handoffPrompt(page).getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(handoffPrompt(page)).toBeHidden({ timeout: 30_000 });
  await expect.poll(() => new URL(page.url()).hash).toBe('');
  await expect(page.getByRole('button', { name: /Change flight mode/ }).first(), 'the aircraft arrives first, as its arrival closes the Transmission settings').toBeVisible({ timeout: 30_000 });
  await transmissionTab(page);
  await expect(page.getByText(SECURE, { exact: true })).toBeVisible({ timeout: 30_000 });

  await page.goto(`${TAILNET}/fly/`);
  await page.waitForURL(`${baseURL}/**`, { timeout: 30_000 });
  await expect.poll(() => new URL(page.url()).hash, { timeout: 30_000 }).toBe('');
  await expect(handoffPrompt(page)).toHaveCount(0);
});

base('a link that names a device is only followed once the pilot agrees', async ({ page, baseURL }) => {
  await passWelcome(page);
  await page.goto(`${baseURL}/#connect=${encodeURIComponent(`https://${SECURE}`)}`);
  await handoffPrompt(page).getByRole('button', { name: 'Not now' }).click();
  await expect.poll(() => new URL(page.url()).hash).toBe('');
  await transmissionTab(page);
  await expect(page.getByRole('textbox', { name: 'Aircast device address' })).toBeVisible();
});

base('a device a link names that does not answer is said so, and the link is kept to try again', async ({ page, baseURL }) => {
  await passWelcome(page);
  await page.goto(`${baseURL}/#connect=${encodeURIComponent(NOBODY_SECURE)}`);
  await handoffPrompt(page).getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(handoffPrompt(page).getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 30_000 });
  expect(new URL(page.url()).hash).toContain('connect=');
});

base('a page opened over the tailnet with #local stays on the device', async ({ page }) => {
  await page.goto(`${TAILNET}/fly/#local`);
  await flies(page, TAILNET);
});

base('a page opened over the tailnet stays on the device when the hosted app does not answer, and logs why', async ({ page }) => {
  await page.goto(`${TAILNET_NO_APP}/fly/`);
  await flies(page, TAILNET_NO_APP);
  await openMenu(page, 'Settings');
  await page.getByRole('tablist').getByRole('tab', { name: 'General' }).click();
  await page.getByRole('button', { name: 'App log', exact: true }).click();
  await page.getByPlaceholder('Search…').fill('handoff');
  await expect(page.getByText('handoff stayed reason=app-unreachable page=localhost:18794')).toBeVisible({ timeout: 30_000 });
});

base('a page opened over the tailnet stays on the device when its https address does not answer', async ({ page }) => {
  await page.goto(`${TAILNET_NO_DEVICE}/fly/`);
  await flies(page, TAILNET_NO_DEVICE);
});

base('a page the device served over http flies from there, even when the device names an https address', async ({ page }) => {
  await page.goto(`http://${UPGRADING}/fly/`);
  await expect(mapOrMapButton(page)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: /Change flight mode/ }).first()).toBeVisible({ timeout: 60_000 });
  expect(new URL(page.url()).origin).toBe(`http://${UPGRADING}`);
});

base('a page the device served over plain http, where Chrome hides USB, opens on the https name the device holds a certificate for when asked', async ({ page }) => {
  await page.goto(`${PLAIN_UPGRADING}/fly/`);
  await expect(page.getByRole('button', { name: /Change flight mode/ }).first()).toBeVisible({ timeout: 60_000 });
  await openMenu(page, 'Settings');
  await page.getByRole('tablist').getByRole('tab', { name: 'Control' }).click();
  await expect(page.getByRole('button', { name: 'Allow a USB port' })).toHaveCount(0);
  await Promise.all([page.waitForURL(`https://${SECURE}/**`), page.getByRole('button', { name: 'Open over https' }).click()]);
  await openMenu(page, 'Settings');
  await page.getByRole('tablist').getByRole('tab', { name: 'Control' }).click();
  await expect(page.getByRole('button', { name: 'Allow a USB port' })).toBeVisible();
});

base('a page the device served stays on http when its https name never answers, as it must once the cloud is gone', async ({ page }) => {
  const started = Date.now();
  await page.goto('http://localhost:18787/fly/');
  await expect(mapOrMapButton(page)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: /Change flight mode/ }).first()).toBeVisible({ timeout: 60_000 });
  expect(new URL(page.url()).origin).toBe('http://localhost:18787');
  expect(Date.now() - started).toBeLessThan(30_000);
});

base('a device that hears no flight controller says so and opens its telemetry page', async ({ page }) => {
  await page.goto(`${SILENT}/fly/`);
  const status = page.getByRole('button', { name: /^No flight controller/ });
  await expect(status).toBeVisible({ timeout: 60_000 });
  await status.click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('Aircast e2e-device hears no flight controller. Check it is plugged in and powered on.')).toBeVisible();
  await opensOnTheDevice(page, `${SILENT}/telemetry`, () => sheet.getByRole('button', { name: 'Check device telemetry' }).click());
});

base('on a desktop the Fly screen says what the device is missing and opens its telemetry page', async ({ page }) => {
  await page.goto(`${SILENT}/fly/`);
  await page.getByRole('button', { name: 'Map', exact: true }).click({ timeout: 60_000 });
  await expect(page.getByText('Aircast e2e-device hears no flight controller. Check it is plugged in and powered on.')).toBeVisible({ timeout: 60_000 });
  await opensOnTheDevice(page, `${SILENT}/telemetry`, () => page.getByRole('button', { name: 'Check device', exact: true }).click());
});

base('on a phone the device page offers to check the device, not to add a link', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${SILENT}/fly/`);
  await expect(page.getByRole('button', { name: 'Check device' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Add a link' })).toHaveCount(0);
});

base('a device in fight mode records nothing, not even in the browser', async ({ page }) => {
  await page.addLocatorHandler(page.getByRole('dialog').filter({ hasText: 'did not respond to request for parameters' }), (dialog) => dialog.getByRole('button', { name: 'OK' }).click());
  await page.goto(`${FIGHT}/fly/`);
  await expect(page.getByRole('button', { name: /Change flight mode/ }).first()).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => page.locator('video').first().evaluate((element: HTMLVideoElement) => element.videoWidth), { timeout: 30_000 }).toBeGreaterThan(0);
  await expect(page.getByText('Fight mode: nothing is recorded.').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Start recording' }).first()).toBeDisabled();
  const asked = await page.evaluate(
    async (module) => ((await import(module)) as { Qgc: { invoke: (path: string) => Promise<unknown> } }).Qgc.invoke('video.startRecording'),
    '/src/bridge/Qgc.ts',
  );
  expect(asked, 'the core refuses even when asked directly').not.toBe(true);
  await expect(page.getByRole('button', { name: 'Stop recording' })).toHaveCount(0);
});

test('two apps open on one device keep each other’s settings: a save carries only its own changes', async ({ device, browser }) => {
  const deviceText = async () => ((await (await fetch(`${DEVICE}/fly/settings`)).json()) as { text: string }).text;
  const elsewhere = await browser.newContext();
  const other = await elsewhere.newPage();
  await other.goto(`${DEVICE.replace('localhost', '127.0.0.1')}/fly/`);
  await expect(mapOrMapButton(other)).toBeVisible({ timeout: 60_000 });
  await openMenu(device, 'Settings');
  await device.getByRole('textbox', { name: 'Search settings' }).fill('ADS-B');
  await device.getByRole('switch', { name: 'Show nearby aircraft (ADS-B)' }).click();
  await expect.poll(deviceText, { timeout: 10_000 }).toContain('adsbServerConnectEnabled="true"');
  await openMenu(other, 'Settings');
  await other.getByRole('textbox', { name: 'Search settings' }).fill('sticks');
  await other.getByRole('switch', { name: 'Enabled' }).click();
  await expect.poll(deviceText, { message: 'the second app saved its sticks', timeout: 10_000 }).toContain('virtualJoystick="true"');
  expect(await deviceText(), 'owel-red-01 lost a switch each time an app opened before it saved its whole copy over it').toContain('adsbServerConnectEnabled="true"');
  await other.getByRole('textbox', { name: 'Search settings' }).fill('ADS-B');
  await expect(other.getByRole('switch', { name: 'Show nearby aircraft (ADS-B)' }), 'and the second app took the first one’s switch on board').toBeChecked();
  await elsewhere.close();
});

const deviceSettings = async () => ((await (await fetch(`${DEVICE}/fly/settings`)).json()) as { text: string }).text;

const setFact = (page: Page, path: string, value: boolean) =>
  page.evaluate(async ([module, fact, wanted]) => {
    const { Qgc } = (await import(module)) as { Qgc: { set: (path: string, value: unknown) => Promise<unknown> } };
    await Qgc.set(fact, wanted);
  }, ['/src/bridge/Qgc.ts', path, value] as const);

const factOn = (page: Page, path: string) =>
  page.evaluate(async ([module, fact]) => {
    const { Qgc } = (await import(module)) as { Qgc: { get: (path: string) => Promise<{ value: unknown }> } };
    return (await Qgc.get(fact)).value;
  }, ['/src/bridge/Qgc.ts', path] as const);

const MUTED = 'settings.appSettings.audioMuted';
const STICKS = 'settings.appSettings.virtualJoystick';
const TRAFFIC = 'settings.adsbVehicleManagerSettings.adsbServerConnectEnabled';

const holdMuteSave = async (page: Page) => {
  const [reached, released] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
  await page.route('**/fly/settings', async (route) => {
    if (route.request().method() === 'PUT' && route.request().postData()?.includes('audioMuted')) {
      reached.resolve();
      await released.promise;
    }
    await route.continue();
  });
  return { reached: reached.promise, release: () => released.resolve() };
};

const secondApp = async (browser: Browser) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${DEVICE.replace('localhost', '127.0.0.1')}/fly/`);
  await expect(mapOrMapButton(page)).toBeVisible({ timeout: 60_000 });
  return page;
};

test('two apps saving at the same moment both keep their change', async ({ device, browser }) => {
  const other = await secondApp(browser);
  const save = await holdMuteSave(other);
  await setFact(other, MUTED, true);
  await save.reached;
  await setFact(device, STICKS, true);
  await expect.poll(deviceSettings).toContain('virtualJoystick="true"');
  save.release();
  await expect.poll(deviceSettings).toContain('audioMuted="true"');
  expect(await deviceSettings(), 'the held save was built before the sticks were turned on').toContain('virtualJoystick="true"');
  await expect.poll(() => factOn(other, STICKS)).toBe(true);
  await other.context().close();
});

test('a setting changed while an earlier save is still on its way stays changed, and so does what another app saved', async ({ device, browser }) => {
  const other = await secondApp(browser);
  await setFact(device, STICKS, true);
  await expect.poll(deviceSettings).toContain('virtualJoystick="true"');
  const save = await holdMuteSave(other);
  await setFact(other, MUTED, true);
  await save.reached;
  await setFact(other, TRAFFIC, true);
  save.release();
  await expect.poll(deviceSettings).toContain('adsbServerConnectEnabled="true"');
  expect(await deviceSettings()).toContain('virtualJoystick="true"');
  expect(await deviceSettings()).toContain('audioMuted="true"');
  await expect.poll(() => Promise.all([MUTED, STICKS, TRAFFIC].map((path) => factOn(other, path)))).toEqual([true, true, true]);
  await other.context().close();
});

test('settings live on the device, so another address or browser for it opens with them', async ({ device, browser }) => {
  await openMenu(device, 'Settings');
  await device.getByRole('textbox', { name: 'Search settings' }).fill('ADS-B');
  await device.getByRole('switch', { name: 'Show nearby aircraft (ADS-B)' }).click();
  await expect(device.getByRole('switch', { name: 'Show nearby aircraft (ADS-B)' })).toBeChecked();
  await expect.poll(async () => ((await (await fetch(`${DEVICE}/fly/settings`)).json()) as { text: string }).text, { timeout: 10_000 }).toContain('adsbServerConnectEnabled="true"');
  const elsewhere = await browser.newContext();
  const other = await elsewhere.newPage();
  await other.goto(`${DEVICE.replace('localhost', '127.0.0.1')}/fly/`);
  await expect(mapOrMapButton(other)).toBeVisible({ timeout: 60_000 });
  await openMenu(other, 'Settings');
  await other.getByRole('textbox', { name: 'Search settings' }).fill('ADS-B');
  await expect(other.getByRole('switch', { name: 'Show nearby aircraft (ADS-B)' })).toBeChecked();
  await elsewhere.close();
});

const savedElsewhere = (url: string): string => ['[LinkConfigurations]', 'Link0\\auto="true"', 'Link0\\high_latency="false"', 'Link0\\name="Aircast e2e-device"', 'Link0\\type="7"', `Link0\\url="${url}"`, 'count="1"', ''].join('\n');

test('a device page connects to its device when another address for it saved the link last', async ({ device }) => {
  await device.goto('about:blank');
  await fetch(`${DEVICE}/fly/settings`, { method: 'PUT', body: JSON.stringify({ text: savedElsewhere('ws://localhost:1/mavlink') }) });
  await device.goto(`${DEVICE}/fly/`);
  await expect(device.getByRole('button', { name: /Change flight mode/ }).first()).toBeVisible({ timeout: 20_000 });
});

test('a drone opened at a second address connects there at once and lists its camera once, while the first page keeps its own address', async ({ browser }) => {
  const addresses = [SERVICED, SERVICED.replace('localhost', '127.0.0.1')];
  await expect.poll(async () => (await fetch(`${SERVICED}/fly/settings`)).status, { timeout: 60_000 }).toBe(200);
  const open = async (address: string) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const dialled: string[] = [];
    page.on('websocket', (socket) => {
      if (socket.url().endsWith('/fly/mavlink')) dialled.push(socket.url());
    });
    await page.goto(`${address}/fly/`);
    await expect(page.getByRole('button', { name: /Change flight mode/ }).first()).toBeVisible({ timeout: 60_000 });
    return { context, page, dialled, mavlink: `${address.replace('http', 'ws')}/fly/mavlink`, camera: `${address.replace(/:\d+$/, '')}:8889/e2e/whep` };
  };
  const cameras = (page: Page) =>
    page.evaluate(async (module) => {
      const { Qgc } = (await import(module)) as { Qgc: { get: (path: string) => Promise<{ cameras: { url: string }[] }> } };
      return (await Qgc.get('view.cameras')).cameras.map(({ url }) => url).filter((url) => url !== '');
    }, '/src/bridge/Qgc.ts');
  const setMuted = (page: Page, muted: boolean) =>
    page.evaluate(async ([module, value]) => {
      const { Qgc } = (await import(module)) as { Qgc: { set: (path: string, value: unknown) => Promise<unknown> } };
      await Qgc.set('settings.appSettings.audioMuted', value);
    }, ['/src/bridge/Qgc.ts', muted] as const);
  const saved = async () => ((await (await fetch(`${SERVICED}/fly/settings`)).json()) as { text: string }).text;

  const first = await open(addresses[0]);
  await expect.poll(saved, { timeout: 15_000 }).toContain(first.mavlink);
  const second = await open(addresses[1]);
  await setMuted(first.page, true);
  await expect.poll(saved, { timeout: 15_000 }).toContain('audioMuted="true"');
  await setMuted(second.page, false);
  await expect.poll(saved, { timeout: 15_000 }).toContain('audioMuted="false"');

  const visits = [first, second];
  visits.map(({ dialled, mavlink }) => expect.soft([...new Set(dialled)], 'every address the page dialled').toEqual([mavlink]));
  await Promise.all(visits.map(async ({ page, camera }) => expect.poll(() => cameras(page), { timeout: 15_000 }).toEqual([camera])));
  await Promise.all(visits.map(({ context }) => context.close()));
});
