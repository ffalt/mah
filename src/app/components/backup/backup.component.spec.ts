import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideTranslateService } from '@ngx-translate/core';
import { type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as clipboard from '../../model/clipboard';
import * as download from '../../model/download';
import { NewerBackupError, createBackup, isBackupText, parseBackup } from '../../model/backup';
import * as backup from '../../model/backup';
import { Game } from '../../model/game';
import { GAME_MODE_STANDARD } from '../../model/consts';
import type { Layout, LoadLayout } from '../../model/types';
import { LayoutService } from '../../service/layout.service';
import { LocalstorageService } from '../../service/localstorage.service';
import { BackupComponent } from './backup.component';

const SCORE = '{"winCount":3}';
const BACKUP = createBackup({ 'score.new': SCORE }, 'TEST');
const BUILT_IN: Layout = { id: 'built-in', name: 'Built-in', category: 'Classic', mapping: [[0, 0, 0], [0, 2, 0]] };
const CUSTOM: LoadLayout = { id: 'custom', name: 'Custom', map: [[0, [[0, 0], [2, 0]]]] };

const mah = (...boards: Array<LoadLayout>): string => JSON.stringify({ mah: '1.0', boards });

describe('BackupComponent', () => {
	let fixture: ComponentFixture<BackupComponent>;
	let component: BackupComponent;
	let layoutService: LayoutService;
	let storage: LocalstorageService;
	let reload: MockInstance;
	let confirm: MockInstance;

	beforeEach(async () => {
		localStorage.clear();
		await TestBed.configureTestingModule({
			imports: [BackupComponent],
			providers: [provideTranslateService(), provideHttpClient()]
		}).compileComponents();
		layoutService = TestBed.inject(LayoutService);
		layoutService.layouts = { items: [BUILT_IN] };
		layoutService.loaded = true;
		storage = TestBed.inject(LocalstorageService);
		fixture = TestBed.createComponent(BackupComponent);
		component = fixture.componentInstance;
		reload = vi.spyOn(component, 'reload').mockReturnValue(undefined);
		confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
		localStorage.setItem('mah.settings', '{"lang":"de"}');
		fixture.detectChanges();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		localStorage.clear();
	});

	const query = <T extends HTMLElement>(selector: string): T | null =>
		(fixture.nativeElement as HTMLElement).querySelector<T>(selector);

	const selectFile = async (content: string, section: 'file' | 'layouts' = 'file'): Promise<void> => {
		const file = { size: content.length, text: async () => Promise.resolve(content) } as File;
		await component.importFile({ target: { files: [file], value: 'x' } } as unknown as Event, section);
	};

	describe('saving', () => {
		it('should export the stored data to a dated file', async () => {
			const save = vi.spyOn(download, 'saveTextFile').mockResolvedValue(true);

			await component.exportFile();

			const [filename, text] = save.mock.calls[0];
			expect(filename).toMatch(/^mah-\d{4}-\d{2}-\d{2}\.mahbackup$/);
			expect(parseBackup(text)).toEqual({ settings: '{"lang":"de"}' });
			expect(component.message()?.key).toBe('DATA_EXPORTED');
		});

		it('should stay silent when the save dialog was cancelled', async () => {
			vi.spyOn(download, 'saveTextFile').mockResolvedValue(false);

			await component.exportFile();

			expect(component.message()).toBeUndefined();
		});

		it('should report a failed export', async () => {
			vi.spyOn(download, 'saveTextFile').mockRejectedValue(new Error('disk full'));

			await component.exportFile();

			expect(component.message()).toEqual({ key: 'DATA_FAILED', isError: true });
		});

		it('should copy the backup to the clipboard', async () => {
			const copy = vi.spyOn(clipboard, 'copyText').mockResolvedValue(true);

			await component.copy();

			expect(isBackupText(copy.mock.calls[0][0])).toBe(true);
			expect(component.message()?.key).toBe('DATA_COPIED');
			expect(component.manualCopy()).toBeUndefined();
		});

		it('should show the text when it cannot be copied', async () => {
			vi.spyOn(clipboard, 'copyText').mockResolvedValue(false);

			await component.copy();
			fixture.detectChanges();

			expect(isBackupText(query<HTMLTextAreaElement>('textarea')?.value ?? '')).toBe(true);
		});
	});

	describe('restoring', () => {
		it('should replace the data and reload', async () => {
			await selectFile(BACKUP);

			expect(storage.exportEntries()).toEqual({ 'score.new': SCORE });
			expect(reload).toHaveBeenCalledTimes(1);
		});

		it('should restore from the clipboard', async () => {
			vi.spyOn(clipboard, 'pasteText').mockResolvedValue(BACKUP);

			await component.paste('clipboard');

			expect(storage.exportEntries()).toEqual({ 'score.new': SCORE });
			expect(reload).toHaveBeenCalledTimes(1);
		});

		it('should offer a text box when the clipboard cannot be read', async () => {
			vi.spyOn(clipboard, 'pasteText').mockResolvedValue(undefined);

			await component.paste('clipboard');
			fixture.detectChanges();
			const box = query<HTMLTextAreaElement>('textarea');
			if (box) {
				box.value = BACKUP;
			}
			query('.paste-import')?.click();
			await fixture.whenStable();

			expect(storage.exportEntries()).toEqual({ 'score.new': SCORE });
			expect(reload).toHaveBeenCalledTimes(1);
		});

		it('should change nothing when the confirmation is declined', async () => {
			confirm.mockReturnValue(false);

			await selectFile(BACKUP);

			expect(storage.exportEntries()).toEqual({ settings: '{"lang":"de"}' });
			expect(reload).not.toHaveBeenCalled();
		});

		it('should drop an earlier error when the retry is declined', async () => {
			confirm.mockReturnValue(false);
			await component.importText('junk', 'clipboard');

			await component.importText(BACKUP, 'clipboard');

			expect(component.message()).toBeUndefined();
		});

		it('should not reload when the data could not be written', async () => {
			vi.spyOn(storage, 'replaceEntries').mockReturnValue(false);

			await selectFile(BACKUP);

			expect(component.message()).toEqual({ key: 'DATA_FAILED', isError: true });
			expect(reload).not.toHaveBeenCalled();
		});

		it.each([['damaged backup', BACKUP.slice(0, -8)], ['junk', 'hello'], ['empty text', ''], ['layout', mah(CUSTOM)]])('should reject %s without asking', async (_name, text) => {
			await selectFile(text);

			expect(component.message()).toEqual({ key: 'DATA_INVALID', isError: true });
			expect(confirm).not.toHaveBeenCalled();
			expect(storage.exportEntries()).toEqual({ settings: '{"lang":"de"}' });
		});

		it('should tell when the backup was made by a newer version', async () => {
			vi.spyOn(backup, 'parseBackup').mockImplementation(() => {
				throw new NewerBackupError('newer');
			});

			await selectFile(BACKUP);

			expect(component.message()).toEqual({ key: 'DATA_NEWER', isError: true });
			expect(confirm).not.toHaveBeenCalled();
			expect(storage.exportEntries()).toEqual({ settings: '{"lang":"de"}' });
		});

		it('should reject a file that is too large without reading it', async () => {
			const text = vi.fn();
			const target = { files: [{ size: 11 * 1024 * 1024, text }], value: 'x' };
			await component.importFile({ target } as unknown as Event, 'file');

			expect(text).not.toHaveBeenCalled();
			expect(component.message()?.key).toBe('DATA_INVALID');
			expect(target.value).toBe('');
		});

		it('should keep the running game and its custom layout when it is not in the backup', async () => {
			const layout = layoutService.expandLayout(CUSTOM, true);
			layoutService.importCustomLayouts([CUSTOM]);
			const game = new Game(storage);
			game.start(layout, 'MODE_SOLVABLE', GAME_MODE_STANDARD);
			game.pause();

			await selectFile(BACKUP);
			const reloaded = new Game(storage);

			expect(storage.getCustomLayouts()?.map(stored => stored.id)).toEqual(['custom']);
			expect(reloaded.load()).toBe(true);
			expect(reloaded.layoutID).toBe(layout.id);
			expect(reloaded.board.count()).toBe(2);
		});
	});

	describe('restoring over existing results', () => {
		const FULL_BACKUP = createBackup({ 'settings': '{"lang":"fr"}', 'score.old': '{"winCount":3}', 'score.new': SCORE }, 'TEST');

		beforeEach(async () => {
			localStorage.setItem('mah.score.old', '{"winCount":1,"loseCount":2}');
			localStorage.setItem('mah.score.mine', '{"winCount":4}');
			await selectFile(FULL_BACKUP);
			fixture.detectChanges();
		});

		it('should ask before changing anything', () => {
			expect(query('dialog[open] .merge')).not.toBeNull();
			expect(confirm).not.toHaveBeenCalled();
			expect(reload).not.toHaveBeenCalled();
			expect(storage.getSettings()).toEqual({ lang: 'de' });
		});

		it('should merge the results and overwrite the settings', () => {
			query('.merge')?.click();

			expect(storage.getSettings()).toEqual({ lang: 'fr' });
			expect(storage.getScore('old')).toEqual({ winCount: 4, loseCount: 2 });
			expect(storage.getScore('new')).toEqual({ winCount: 3 });
			expect(storage.getScore('mine')).toEqual({ winCount: 4 });
			expect(reload).toHaveBeenCalledTimes(1);
		});

		it('should keep the custom layouts when replacing', () => {
			layoutService.importCustomLayouts([CUSTOM]);

			query('.replace')?.click();

			expect(storage.getCustomLayouts()?.map(stored => stored.id)).toEqual(['custom']);
			expect(storage.getScore('mine')).toBeUndefined();
		});

		it('should replace everything', () => {
			query('.replace')?.click();

			expect(storage.exportEntries()).toEqual(parseBackup(FULL_BACKUP));
			expect(reload).toHaveBeenCalledTimes(1);
		});

		it('should change nothing when cancelled', () => {
			const before = storage.exportEntries();

			query('.cancel')?.click();
			fixture.detectChanges();

			expect(storage.exportEntries()).toEqual(before);
			expect(query('dialog[open]')).toBeNull();
			expect(reload).not.toHaveBeenCalled();
		});

		it('should keep key presses away from the game behind the question', () => {
			document.body.append(fixture.nativeElement as HTMLElement);
			const behind = vi.fn();
			document.addEventListener('keydown', behind);

			query('dialog .merge')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
			document.removeEventListener('keydown', behind);

			expect(behind).not.toHaveBeenCalled();
		});

		it('should cancel when the browser closes the dialog', () => {
			query('dialog')?.dispatchEvent(new Event('close'));

			expect(component.pendingRestore()).toBeUndefined();
			expect(reload).not.toHaveBeenCalled();
		});

		it('should cancel with a click beside the dialog, but not inside', () => {
			query('dialog .content')?.click();

			expect(component.pendingRestore()).toBeDefined();

			query('dialog')?.click();
			fixture.detectChanges();

			expect(component.pendingRestore()).toBeUndefined();
			expect(query('dialog[open]')).toBeNull();
		});

		it('should ignore pasting while the question is open', async () => {
			Object.defineProperty(fixture.nativeElement, 'offsetParent', { value: document.body, configurable: true });
			const add = vi.spyOn(layoutService, 'importCustomLayouts');

			await component.importPasted({ clipboardData: { getData: () => mah(CUSTOM) } } as unknown as ClipboardEvent);

			expect(add).not.toHaveBeenCalled();
			expect(component.pendingRestore()).toBeDefined();
		});

		it('should drop the question when another action is started', async () => {
			vi.spyOn(download, 'saveTextFile').mockResolvedValue(true);

			await component.exportFile();

			expect(component.pendingRestore()).toBeUndefined();
		});

		it('should report when the merged data could not be written', () => {
			vi.spyOn(storage, 'replaceEntries').mockReturnValue(false);

			query('.merge')?.click();

			expect(component.message()).toEqual({ key: 'DATA_FAILED', isError: true });
			expect(reload).not.toHaveBeenCalled();
		});
	});

	describe('custom layouts', () => {
		it('should add layouts without asking, replacing or reloading', async () => {
			await selectFile(mah(CUSTOM), 'layouts');

			expect(component.message()).toEqual({ key: 'DATA_LAYOUTS_ADDED', params: { count: 1 } });
			expect(layoutService.layouts.items.map(layout => layout.id)).toEqual(['built-in', 'custom']);
			expect(storage.getSettings()).toEqual({ lang: 'de' });
			expect(confirm).not.toHaveBeenCalled();
			expect(reload).not.toHaveBeenCalled();
		});

		it('should reject a backup without asking', async () => {
			await selectFile(BACKUP, 'layouts');

			expect(component.message()).toEqual({ key: 'DATA_LAYOUTS_INVALID', isError: true });
			expect(confirm).not.toHaveBeenCalled();
			expect(storage.exportEntries()).toEqual({ settings: '{"lang":"de"}' });
		});

		it('should report and not add layouts that could not be stored', async () => {
			vi.spyOn(storage, 'storeCustomLayouts').mockReturnValue(false);

			await selectFile(mah(CUSTOM), 'layouts');

			expect(component.message()).toEqual({ key: 'DATA_FAILED', isError: true });
			expect(layoutService.layouts.items.map(layout => layout.id)).toEqual(['built-in']);
		});

		it('should report layouts that are already available', async () => {
			await selectFile(mah(CUSTOM), 'layouts');
			await selectFile(mah(CUSTOM, { ...CUSTOM, id: 'built-in' }), 'layouts');

			expect(component.message()).toEqual({ key: 'DATA_LAYOUTS_KNOWN' });
			expect(storage.getCustomLayouts()).toHaveLength(1);
		});
	});

	it.each([['clipboard', 'DATA_INVALID'], ['layouts', 'DATA_LAYOUTS_ADDED']] as const)('should show the text box and the result only in the %s section', async (section, key) => {
		vi.spyOn(clipboard, 'pasteText').mockResolvedValue(undefined);

		await component.paste(section);
		fixture.detectChanges();

		const boxes = (fixture.nativeElement as HTMLElement).querySelectorAll('textarea');
		expect(boxes).toHaveLength(1);
		expect(boxes[0].closest('fieldset')?.className).toBe(section);

		boxes[0].value = mah(CUSTOM);
		query('.paste-import')?.click();
		await fixture.whenStable();
		fixture.detectChanges();

		const messages = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.message'))
			.filter(message => message.textContent?.trim());
		expect(messages.map(message => message.closest('fieldset')?.className)).toEqual([section]);
		expect(messages[0].textContent).toContain(key);
	});

	it('should report an empty clipboard instead of opening the text box', async () => {
		vi.spyOn(clipboard, 'pasteText').mockResolvedValue('');

		await component.paste('layouts');
		fixture.detectChanges();

		expect(query('textarea')).toBeNull();
		expect(query('.layouts .message')?.textContent).toContain('DATA_LAYOUTS_INVALID');
	});

	describe('pasting with the keyboard', () => {
		const show = (visible: boolean): void => {
			Object.defineProperty(fixture.nativeElement, 'offsetParent', { value: visible ? document.body : null, configurable: true });
		};

		const pasteInto = async (target: EventTarget | null, text: string): Promise<void> => {
			target?.dispatchEvent(Object.assign(new Event('paste', { bubbles: true }), { clipboardData: { getData: () => text } }));
			await fixture.whenStable();
			fixture.detectChanges();
		};

		beforeEach(() => {
			document.body.append(fixture.nativeElement as HTMLElement);
			show(true);
		});

		it('should add a layout without using the button first', async () => {
			await pasteInto(document.body, mah(CUSTOM));

			expect(query('.layouts .message')?.textContent).toContain('DATA_LAYOUTS_ADDED');
		});

		it('should ask before restoring a backup', async () => {
			await pasteInto(document.body, BACKUP);

			expect(confirm).toHaveBeenCalledTimes(1);
			expect(reload).toHaveBeenCalledTimes(1);
			expect(component.activeSection()).toBe('clipboard');
		});

		it('should import text pasted into the text box once', async () => {
			const add = vi.spyOn(layoutService, 'importCustomLayouts');
			vi.spyOn(clipboard, 'pasteText').mockResolvedValue(undefined);
			await component.paste('layouts');
			fixture.detectChanges();

			await pasteInto(query('textarea'), mah(CUSTOM));

			expect(add).toHaveBeenCalledTimes(1);
			expect(query('textarea')).toBeNull();
			expect(query('.layouts .message')?.textContent).toContain('DATA_LAYOUTS_ADDED');
		});

		it('should not add a layout pasted into the text box for backups', async () => {
			const add = vi.spyOn(layoutService, 'importCustomLayouts');
			vi.spyOn(clipboard, 'pasteText').mockResolvedValue(undefined);
			await component.paste('clipboard');
			fixture.detectChanges();

			await pasteInto(query('textarea'), mah(CUSTOM));

			expect(add).not.toHaveBeenCalled();
			expect(query('.clipboard .message')?.textContent).toContain('DATA_INVALID');
		});

		it('should ignore pasting while another tab is shown', async () => {
			show(false);

			await pasteInto(document.body, BACKUP);

			expect(confirm).not.toHaveBeenCalled();
			expect(component.activeSection()).toBeUndefined();
		});
	});

	it('should only offer matching files in each file dialog', () => {
		expect(query('.file input')?.getAttribute('accept')).toBe('.mahbackup');
		expect(query('.layouts input')?.getAttribute('accept')).toBe('.mah');
	});

	it('should link to the Mahseum in the layouts section', () => {
		expect(query('.layouts a')?.getAttribute('href')).toBe('https://ffalt.github.io/mahseum/');
	});

	it('should disable every action when nothing can be stored', () => {
		storage.persistent.set(false);
		fixture.detectChanges();

		const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(':scope fieldset button'));
		expect(buttons).toHaveLength(6);
		expect(buttons.every(button => button.disabled)).toBe(true);
	});
});
