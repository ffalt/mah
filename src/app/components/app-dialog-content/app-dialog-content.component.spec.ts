import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { AppService } from '../../service/app.service';
import { AppDialogContentComponent } from './app-dialog-content.component';
import { By } from '@angular/platform-browser';
import { LayoutService } from '../../service/layout.service';
import { LocalstorageService } from '../../service/localstorage.service';
import type { LayoutScoreStore } from '../../model/types';
import { environment } from '../../../environments/environment';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';

describe('AppDialogContentComponent', () => {
	let component: AppDialogContentComponent;
	let fixture: ComponentFixture<AppDialogContentComponent>;
	let translateService: TranslateService;

	beforeEach(async () =>
		TestBed.configureTestingModule({
			imports: [AppDialogContentComponent],
			providers: [provideTranslateService(), AppService]
		})
			.compileComponents());

	beforeEach(() => {
		fixture = TestBed.createComponent(AppDialogContentComponent);
		component = fixture.componentInstance;
		translateService = TestBed.inject(TranslateService);
		fixture.detectChanges();
	});

	it('should create', async () => {
		expect(component).toBeTruthy();
	});

	it('should have a description in en.json for every shortcut it lists', () => {
		const en = JSON.parse(readFileSync('./src/assets/i18n/en.json', 'utf8')) as Record<string, string>;
		const missing = component.shortcuts()
			.flatMap(shortcut => [shortcut.name, `${shortcut.name}_LONG`])
			.filter(key => !(key in en));

		expect(missing).toEqual([]);
	});

	it('should initialize with shortcuts array', () => {
		expect(component.shortcuts()).toBeDefined();
		// the daily challenge shortcut only exists when the feature is enabled
		expect(component.shortcuts()).toHaveLength(environment.daily ? 10 : 9);
		expect(component.shortcuts()[0].key).toBe('T');
		expect(component.shortcuts()[0].name).toBe('HINT');
	});

	it('should list the daily challenge shortcut only when enabled', () => {
		const daily = component.shortcuts().find(shortcut => shortcut.name === 'DAILY_CHALLENGE');
		expect(daily?.key).toBe(environment.daily ? 'D' : undefined);
	});

	it('should render the how to play section', () => {
		const howToPlaySection = fixture.debugElement.query(By.css('.how'));
		expect(howToPlaySection).toBeTruthy();

		const heading = howToPlaySection.query(By.css('legend'));
		expect(heading).toBeTruthy();
	});

	it('should render the license section', () => {
		const licenseSection = fixture.debugElement.query(By.css('.license'));
		expect(licenseSection).toBeTruthy();

		const heading = licenseSection.query(By.css('legend'));
		expect(heading).toBeTruthy();

		const licenseList = licenseSection.query(By.css('.license-list'));
		expect(licenseList).toBeTruthy();

		const licenseItems = licenseList.queryAll(By.css('.license-list > div'));
		expect(licenseItems).toHaveLength(6);
	});

	it('should render the shortcuts section', () => {
		const shortcutsSection = fixture.debugElement.query(By.css('.keyboard'));
		expect(shortcutsSection).toBeTruthy();

		const heading = shortcutsSection.query(By.css('legend'));
		expect(heading).toBeTruthy();

		const shortcutsList = shortcutsSection.query(By.css('.keyboard-list'));
		expect(shortcutsList).toBeTruthy();
	});

	it('should render all shortcuts from the shortcuts array', () => {
		const shortcutItems = fixture.debugElement.queryAll(By.css('.keyboard-list li'));
		expect(shortcutItems).toHaveLength(component.shortcuts().length);

		// Check the first shortcut
		const firstShortcut = shortcutItems[0];
		const keyElement = firstShortcut.query(By.css('.key'));
		expect(keyElement.nativeElement.textContent).toBe('T');

		const iconElement = firstShortcut.query(By.css('app-icon-hint'));
		expect(iconElement).toBeTruthy();

		const nameElement = firstShortcut.query(By.css('.name'));
		expect(nameElement).toBeTruthy();
	});

	it('should render shortcuts with icons correctly', () => {
		// Get all shortcut elements
		const shortcutItems = fixture.debugElement.queryAll(By.css('.keyboard-list li'));

		// Filter shortcuts that have icons
		const shortcutsWithIcons = component.shortcuts()
			.map((shortcut, index) => ({ shortcut, index }))
			.filter(item => item.shortcut.icon);

		// Check that shortcuts with icons have the correct icon elements
		for (const { shortcut, index } of shortcutsWithIcons) {
			const shortcutElement = shortcutItems[index];
			const keyElement = shortcutElement.query(By.css('.key'));
			expect(keyElement.nativeElement.textContent).toBe(shortcut.key);

			const iconID = shortcut.icon.name.replace('Icon', '').replace('Component', '').toLowerCase();
			const iconName = `app-icon-${iconID}`;
			const iconElement = shortcutElement.query(By.css(iconName));
			if (!iconElement) {
				console.log(`Checking shortcut "${shortcut.name}" for icon "${iconName}"`);
			}
			expect(iconElement).toBeTruthy();
		}
	});

	it('should render shortcuts with emoji correctly', () => {
		// Get all shortcut elements
		const shortcutItems = fixture.debugElement.queryAll(By.css('.keyboard-list li'));

		// Filter shortcuts that don't have icons (use emoji instead)
		const shortcutsWithEmoji = component.shortcuts()
			.map((shortcut, index) => ({ shortcut, index }))
			.filter(item => !item.shortcut.icon);

		// Check that shortcuts without icons have the correct emoji elements
		for (const { shortcut, index } of shortcutsWithEmoji) {
			const shortcutElement = shortcutItems[index];
			const keyElement = shortcutElement.query(By.css('.key'));
			expect(keyElement.nativeElement.textContent).toBe(shortcut.key);
		}
	});

	it('should use translation service for text content', () => {
		// Set up the translation service with some test translations
		const translations = {
			HOW_TO_PLAY: 'How to Play',
			LICENSE: 'License',
			SHORTCUTS: 'Keyboard Shortcuts',
			HINT: 'Hint',
			HINT_LONG: 'Show a hint'
		};
		translateService.setTranslation('en', translations);
		translateService.use('en');

		// Force change detection to apply translations
		fixture.detectChanges();

		// Check that translations are applied to headings
		const howToPlayHeading = fixture.debugElement.query(By.css('.how legend')).nativeElement;
		const licenseHeading = fixture.debugElement.query(By.css('.license legend')).nativeElement;
		const shortcutsHeading = fixture.debugElement.query(By.css('.keyboard legend')).nativeElement;

		expect(howToPlayHeading.textContent).toBe('How to Play');
		expect(licenseHeading.textContent).toBe('License');
		expect(shortcutsHeading.textContent).toBe('Keyboard Shortcuts');

		// Check that translations are applied to shortcuts
		const shortcutItems = fixture.debugElement.queryAll(By.css('.keyboard-list li'));
		const firstShortcut = shortcutItems[0]; // This should be the HINT shortcut
		const nameElement = firstShortcut.query(By.css('.name')).nativeElement;
		const functionElement = firstShortcut.query(By.css('.func')).nativeElement;

		expect(nameElement.textContent).toBe('Hint');
		expect(functionElement.textContent).toBe('Show a hint');
	});

	describe('Tabs', () => {
		const selectedPanels = (): Array<string> => fixture.debugElement.queryAll(By.css('.tabs-input'))
			.filter(input => (input.nativeElement as HTMLInputElement).checked)
			.map(input => (input.nativeElement as HTMLInputElement).id);

		it('should have a panel and a label for every tab', () => {
			for (const tab of component.tabs) {
				expect(fixture.debugElement.query(By.css(`#panel-${tab.id} fieldset`))).toBeTruthy();
				expect(fixture.debugElement.query(By.css(`label[for="tab-${tab.id}"]`))).toBeTruthy();
			}
		});

		it('should show the license below the how to play section', () => {
			const sections = fixture.debugElement.queryAll(By.css('#panel-about fieldset'));

			expect(sections.map(section => (section.nativeElement as HTMLElement).className)).toEqual(['how', 'license']);
		});

		it('should start with the about tab', () => {
			expect(selectedPanels()).toEqual(['tab-about']);
		});

		it('should reopen with the last selected tab', () => {
			(fixture.debugElement.query(By.css('#tab-stats')).nativeElement as HTMLInputElement).click();

			fixture = TestBed.createComponent(AppDialogContentComponent);
			fixture.detectChanges();

			expect(selectedPanels()).toEqual(['tab-stats']);
		});
	});

	describe('Clear times functionality', () => {
		beforeEach(() => {
			const layoutService = TestBed.inject(LayoutService);
			const localstorageService = TestBed.inject(LocalstorageService);

			layoutService.layouts = {
				items: [{
					id: 'test-layout',
					name: 'Test Layout',
					category: 'Test Category',
					mapping: []
				}]
			};
			const mockResult: LayoutScoreStore = { winCount: 1, loseCount: 1, bestTime: 100, playTime: 200 };
			vi.spyOn(localstorageService, 'getScores').mockReturnValue(new Map([['test-layout', mockResult]]));

			component.ngOnInit();
			fixture.detectChanges();
		});

		it('should render clear best times button if best times exist', () => {
			const clearButton = fixture.debugElement.query(By.css('button.clear-times'));
			expect(clearButton).toBeTruthy();
		});

		it('should call clearTimesClick when clear times button is clicked', () => {
			const clearTimesClickSpy = vi.spyOn(component, 'clearTimesClick');
			const clearButton = fixture.debugElement.query(By.css('button.clear-times')).nativeElement;
			vi.spyOn(window, 'confirm').mockReturnValue(true);

			const originalConsoleError = console.error;
			console.error = vi.fn();
			clearButton.click();
			console.error = originalConsoleError;

			expect(clearTimesClickSpy).toHaveBeenCalled();
		});

		it('should call clearTimes when confirmed', async () => {
			vi.spyOn(window, 'confirm').mockReturnValue(true);
			const clearTimesSpy = vi.spyOn(component, 'clearTimes').mockImplementation(() => undefined);

			await component.clearTimesClick();

			expect(clearTimesSpy).toHaveBeenCalled();
		});

		it('clears every stored record, not just the layouts still in the list', () => {
			const localstorageService = TestBed.inject(LocalstorageService);
			const orphan: LayoutScoreStore = { winCount: 3, bestTime: 50 };
			vi.spyOn(localstorageService, 'getScores').mockReturnValue(new Map([
				['test-layout', { winCount: 1 } as LayoutScoreStore],
				['deleted-custom-layout', orphan]
			]));
			const clearScoreSpy = vi.spyOn(localstorageService, 'clearScore');

			component.clearTimes();

			expect(clearScoreSpy).toHaveBeenCalledWith('test-layout');
			expect(clearScoreSpy).toHaveBeenCalledWith('deleted-custom-layout');
		});

		it('should not call clearTimes when not confirmed', async () => {
			vi.spyOn(window, 'confirm').mockReturnValue(false);
			const clearTimesSpy = vi.spyOn(component, 'clearTimes');

			await component.clearTimesClick();

			expect(clearTimesSpy).not.toHaveBeenCalled();
		});

		// OnPush: the stats reset must still re-render the view
		it('should reset the stats view after clearing times', async () => {
			expect(component.stats().items.length).toBeGreaterThan(0);
			expect(fixture.debugElement.query(By.css('.stats-list table'))).toBeTruthy();

			vi.spyOn(window, 'confirm').mockReturnValue(true);
			vi.spyOn(component, 'clearTimes').mockImplementation(() => undefined);

			await component.clearTimesClick();
			await fixture.whenStable();
			fixture.detectChanges();

			expect(component.stats().items).toHaveLength(0);
			expect(fixture.debugElement.query(By.css('.stats-empty'))).toBeTruthy();
			expect(fixture.debugElement.query(By.css('.stats-list table'))).toBeFalsy();
		});
	});
});
