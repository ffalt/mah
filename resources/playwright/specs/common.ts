import { expect, type Locator, type Page, test } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';

interface LayoutDefinition {
	id: string;
	name: string;
	cat: string;
}

export async function screenshot(page: Page, name: string) {
	await test.info().attach(`${name}.png`, { body: await page.screenshot(), contentType: 'image/png' });
}

export async function startGame(page: Page, baseURL: string | undefined = undefined) {
	await page.goto(baseURL ?? '/');
	await page.waitForSelector('.controls-top');
	await page.click('button.tutorial-btn-skip');
}

export function loadLanguagesFromI18n(): Array<string> {
	const folder = path.resolve(__dirname, '../../../src/assets/i18n');
	try {
		const entries = fs.readdirSync(folder, { withFileTypes: true });
		return entries
			.filter(ent => ent.isFile() && ent.name.endsWith('.json'))
			.map(ent => path.basename(ent.name, '.json'))
			.sort((a, b) => a.localeCompare(b));
	} catch (error) {
		// eslint-disable-next-line no-console
		console.warn('Failed to read i18n languages, falling back to [en]', error);
		return ['en'];
	}
}

export async function ensureOrientation(page: Page, orientation: 'portrait' | 'landscape') {
	const size = page.viewportSize();
	if (!size) {
		return;
	}
	if (
		((orientation === 'landscape') && size.height >= size.width) ||
		((orientation === 'portrait') && size.width >= size.height)
	) {
		await page.setViewportSize({ width: size.height, height: size.width });
	}
}

export async function startFirstLayout(page: Page) {
	const overlay = page.locator('.overlay.overlay-newgame');
	await expect(overlay).toBeVisible({ timeout: 1000 });
	const layout = overlay.locator('.preview').first();
	await layout.scrollIntoViewIfNeeded();
	await layout.click();
	await expect(overlay).toBeHidden({ timeout: 1000 });
}

export async function startLayout(page: Page, layoutID: string) {
	const overlay = page.locator('.overlay.overlay-newgame');
	await expect(overlay).toBeVisible({ timeout: 2000 });
	const layout = overlay.locator(`#item-${layoutID}`);
	await layout.scrollIntoViewIfNeeded();
	await sleep(100);
	await layout.click();
	await expect(overlay).toBeHidden({ timeout: 2000 });
}

async function openMenuIfClosed(page: Page) {
	const menu = page.locator('.menu');
	const isVisible = await menu.isVisible();
	if (isVisible) {
		return;
	}

	await page.locator('button.menu-button').click();
	await menu.waitFor({ state: 'visible', timeout: 1000 });
}

export async function openSettingsDialog(page: Page) {
	await openMenuIfClosed(page);
	return openDialog(page, 'button:has(app-icon-settings)', 'overlay-settings');
}

// the menu button only exists on very narrow viewports; openMenuIfClosed covers both layouts
export async function enterZenMode(page: Page) {
	await openMenuIfClosed(page);
	await page.locator('button:has(app-icon-zen)').click();
	await expect(page.locator('app-zen-controls')).toBeVisible({ timeout: 2000 });
}

export async function openAppDialog(page: Page) {
	return openDialog(page, 'button:has(app-icon-logo)', 'overlay-app');
}

export async function openInfoDialog(page: Page) {
	await openMenuIfClosed(page);
	return openDialog(page, 'button:has(app-icon-tilesinfo)', 'overlay-info');
}

export async function openGameDialog(page: Page) {
	return openDialog(page, '.ctrl-game button:has(app-icon-restart)', 'overlay-newgame');
}

// the daily challenge is a view inside the layout picker, not a dialog of its own
export async function openDailyChallenge(page: Page) {
	const overlay = page.locator('.overlay.overlay-newgame');
	// the picker is already open on the start screen; wait for it before deciding to open it,
	// otherwise a slow first render looks like a closed dialog
	const alreadyOpen = await overlay.waitFor({ state: 'visible', timeout: 2000 }).then(() => true).catch(() => false);
	if (!alreadyOpen) {
		await openGameDialog(page);
	}
	const tab = overlay.locator('.newgame-tab').nth(1);
	await tab.waitFor({ state: 'visible', timeout: 2000 });
	await tab.click();
	await expect(overlay.locator('app-daily-challenge')).toBeVisible({ timeout: 2000 });
	return overlay;
}

export async function backToLayoutList(page: Page) {
	const overlay = page.locator('.overlay.overlay-newgame');
	await overlay.locator('.newgame-tab').first().click();
	await expect(overlay.locator('app-choose-layout')).toBeVisible({ timeout: 2000 });
	return overlay;
}

export async function startDailyChallenge(page: Page) {
	const overlay = page.locator('.overlay.overlay-newgame');
	const play = overlay.locator('button.daily-play');
	await play.waitFor({ state: 'visible', timeout: 5000 });
	await play.click();
	await expect(overlay).toBeHidden({ timeout: 2000 });
	await expect(page.locator('app-challenge-hud')).toBeVisible({ timeout: 2000 });
}

export interface ScrollMetrics {
	scrollTop: number;
	clientHeight: number;
	scrollHeight: number;
	overflows: boolean;
}

export async function scrollMetrics(locator: Locator): Promise<ScrollMetrics> {
	return locator.evaluate(element => ({
		scrollTop: element.scrollTop,
		clientHeight: element.clientHeight,
		scrollHeight: element.scrollHeight,
		overflows: element.scrollHeight > element.clientHeight + 2
	}));
}

export async function openDialog(page: Page, buttonSelect: string, overlayClass: string) {
	const overlay = page.locator(`.overlay.${overlayClass}`);
	await expect(overlay).toBeHidden({ timeout: 1000 });
	const button = page.locator(buttonSelect);
	await button.waitFor({ state: 'visible', timeout: 1000 });
	await button.click();
	await expect(overlay).toBeVisible({ timeout: 1000 });
	return overlay;
}

export async function closeOverlay(overlay: Locator) {
	const closeButton = overlay.locator('.overlay-popup .close');
	await closeButton.click();
	await expect(overlay).toBeHidden({ timeout: 1000 });
}

export function loadLayouts(): Array<LayoutDefinition> {
	const file = path.resolve(__dirname, '../../../src/assets/data/boards.json');
	const raw = fs.readFileSync(file, 'utf8');
	return JSON.parse(raw) as Array<LayoutDefinition>;
}

export async function sleep(ms: number): Promise<void> {
	return new Promise(resolve => {
		setTimeout(resolve, ms);
	});
}

export const ORIENTATIONS: Array<'portrait' | 'landscape'> = ['portrait', 'landscape'];

export async function setLanguage(page: Page, lang: string) {
	const settingsOverlay = await openSettingsDialog(page);
	const radio = settingsOverlay.locator(`input[name="lang"][value="${lang}"]`).first();
	await radio.waitFor({ state: 'visible', timeout: 1000 });
	await radio.click();
	await closeOverlay(settingsOverlay);
}

export async function setTheme(page: Page, theme: string) {
	const overlaySettings = await openSettingsDialog(page);
	const tabsLabels = overlaySettings.locator('.tabs-labels');
	const hasVisibleTabs = await tabsLabels.isVisible();
	if (hasVisibleTabs) {
		const tabLabel = overlaySettings.locator(`.tabs-labels label[for="tab-theme"]`);
		await tabLabel.waitFor({ state: 'visible' });
		await tabLabel.click();
	}
	const radio = overlaySettings.locator(`input[name="color"][value="${theme}"]`).first();
	await radio.waitFor({ state: 'visible', timeout: 1000 });
	await radio.click();
	return overlaySettings;
}

async function captureTabbedDialogScreenshots(page: Page, open: (page: Page) => Promise<Locator>, name: string, selector: string) {
	const probeOverlay = await open(page);
	const tabsLabels = probeOverlay.locator('.tabs-labels');
	const hasVisibleTabs = await tabsLabels.isVisible();
	if (hasVisibleTabs) {
		const inputs = probeOverlay.locator('.tabs-input');
		const count = await inputs.count();
		await closeOverlay(probeOverlay);

		for (let index = 0; index < count; index++) {
			const overlay = await open(page);
			const input = overlay.locator('.tabs-input').nth(index);
			const tabId = (await input.getAttribute('id')) ?? `tab-${index}`;
			const tabLabel = overlay.locator(`.tabs-labels label[for="${tabId}"]`);
			await tabLabel.waitFor({ state: 'visible' });
			await tabLabel.click();
			await captureDialogScreenshots(page, overlay, `${name}-${tabId}`, selector);
			await closeOverlay(overlay);
		}
	} else {
		await captureDialogScreenshots(page, probeOverlay, name, selector);
		if (await probeOverlay.isVisible()) {
			await closeOverlay(probeOverlay);
		}
	}
}

export async function captureSettingsScreenshots(page: Page) {
	await captureTabbedDialogScreenshots(page, openSettingsDialog, 'settings', 'app-settings');
}

export async function captureAppDialogScreenshots(page: Page) {
	await captureTabbedDialogScreenshots(page, openAppDialog, 'app', 'app-dialog-content');
}

export async function captureInfoScreenshots(page: Page) {
	const overlayInfo = await openInfoDialog(page);
	await captureDialogScreenshots(page, overlayInfo, 'info', '.tiles-content');
	await closeOverlay(overlayInfo);
}

export async function captureDialogScreenshots(page: Page, overlay: Locator, name: string, scrollSelector: string) {
	const popup = overlay.locator('.overlay-popup');
	const target = (await popup.count()) ? popup : overlay;
	const rootHandle = await target.elementHandle();
	if (!rootHandle) {
		return;
	}

	const providedLocator = target.locator(scrollSelector);
	const scrollElement = await providedLocator.elementHandle();

	async function getMetrics() {
		return page.evaluate(element => ({
			scrollTop: element.scrollTop,
			clientHeight: element.clientHeight,
			scrollHeight: element.scrollHeight
		}), scrollElement);
	}

	await sleep(20);

	let shotIndex = 1;
	await screenshot(page, `${name}-${shotIndex}`);

	let { scrollTop, clientHeight, scrollHeight } = await getMetrics();
	if (scrollHeight <= clientHeight + 2) {
		return;
	}
	const overlap = 100;
	const maxShots = 10;
	for (let index = 0; index < maxShots - 1; index++) {
		const nextTop = Math.min(scrollHeight - clientHeight, scrollTop + Math.max(0, clientHeight - overlap));
		if (nextTop <= scrollTop + 1) {
			break;
		}
		await page.evaluate(arguments_ => {
			arguments_.el.scrollTo({ top: arguments_.top, behavior: 'auto' });
		}, { el: scrollElement, top: nextTop });
		await sleep(20);
		({ scrollTop, clientHeight, scrollHeight } = await getMetrics());
		shotIndex += 1;
		await screenshot(page, `${name}-${shotIndex}`);
		if (scrollTop + clientHeight >= scrollHeight - 1) {
			break;
		}
	}
}
