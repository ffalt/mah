import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { environment } from '../../../environments/environment';
import { type BackupEntries, MAX_IMPORT_TEXT_SIZE, NewerBackupError, createBackup, isBackupText, parseBackup, readableEntries } from '../../model/backup';
import { hasMergeableResults, mergeBackup, replaceWithBackup } from '../../model/backup-merge';
import { copyText, pasteText } from '../../model/clipboard';
import { confirmAction } from '../../model/confirm';
import { saveTextFile } from '../../model/download';
import { clickExternalHref } from '../../model/external-links';
import { fileFilter } from '../../model/file-filter';
import { log } from '../../model/log';
import { parseMahFormat } from '../../model/mah-reader';
import { LayoutService } from '../../service/layout.service';
import { LocalstorageService } from '../../service/localstorage.service';

type DataSection = 'file' | 'clipboard' | 'layouts';

interface BackupMessage {
	key: string;
	params?: Record<string, number>;
	isError?: boolean;
}

const BACKUP_EXTENSION = '.mahbackup';

function backupFilename(date: Date): string {
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `mah-${date.getFullYear()}-${month}-${day}${BACKUP_EXTENSION}`;
}

@Component({
	selector: 'app-backup',
	templateUrl: './backup.component.html',
	styleUrls: ['./backup.component.scss'],
	imports: [NgTemplateOutlet, TranslatePipe],
	host: { '(document:paste)': 'importPasted($event)' }
})
export class BackupComponent {
	protected readonly clickExternalHref = clickExternalHref;
	protected readonly backupFilter = fileFilter(BACKUP_EXTENSION);
	protected readonly layoutsFilter = fileFilter('.mah');
	readonly storage = inject(LocalstorageService);
	readonly activeSection = signal<DataSection | undefined>(undefined);
	readonly message = signal<BackupMessage | undefined>(undefined);
	readonly manualCopy = signal<string | undefined>(undefined);
	readonly manualPaste = signal(false);
	readonly pendingRestore = signal<BackupEntries | undefined>(undefined);
	private readonly copyBox = viewChild<ElementRef<HTMLTextAreaElement>>('copyBox');
	private readonly pasteBox = viewChild<ElementRef<HTMLTextAreaElement>>('pasteBox');
	private readonly restoreDialog = viewChild.required<ElementRef<HTMLDialogElement>>('restoreDialog');
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
	private readonly layoutService = inject(LayoutService);
	private readonly translate = inject(TranslateService);

	constructor() {
		effect(() => {
			const dialog = this.restoreDialog().nativeElement;
			if (this.pendingRestore()) {
				dialog.showModal();
			} else if (dialog.open) {
				dialog.close();
			}
		});
	}

	async exportFile(): Promise<void> {
		this.activate('file');
		try {
			if (await saveTextFile(backupFilename(new Date()), this.createText())) {
				this.message.set({ key: 'DATA_EXPORTED' });
			}
		} catch (error) {
			log.error('exporting the backup failed', error);
			this.message.set({ key: 'DATA_FAILED', isError: true });
		}
	}

	async importFile(event: Event, section: DataSection): Promise<void> {
		this.activate(section);
		const element = event.target as HTMLInputElement;
		const file = element.files?.[0];
		if (!file) {
			return;
		}
		try {
			if (file.size > MAX_IMPORT_TEXT_SIZE) {
				this.reportInvalid();
				return;
			}
			await this.importText(await file.text(), section);
		} catch (error) {
			log.error('reading the import file failed', error);
			this.reportInvalid();
		} finally {
			element.value = '';
		}
	}

	async copy(): Promise<void> {
		this.activate('clipboard');
		const text = this.createText();
		if (await copyText(text)) {
			this.message.set({ key: 'DATA_COPIED' });
			return;
		}
		this.manualCopy.set(text);
		setTimeout(() => this.copyBox()?.nativeElement.select(), 0);
	}

	async paste(section: DataSection): Promise<void> {
		this.activate(section);
		const text = await pasteText();
		if (text !== undefined) {
			await this.importText(text, section);
			return;
		}
		this.manualPaste.set(true);
		setTimeout(() => this.pasteBox()?.nativeElement.focus(), 0);
	}

	async importPasted(event: ClipboardEvent): Promise<void> {
		const text = event.clipboardData?.getData('text/plain');
		if (!text || !this.storage.persistent() || !this.isShown() || this.pendingRestore()) {
			return;
		}
		const active = this.activeSection();
		if (active && event.target === this.pasteBox()?.nativeElement) {
			await this.importText(text, active);
			return;
		}
		const section = isBackupText(text) ? 'clipboard' : 'layouts';
		this.activate(section);
		await this.importText(text, section);
	}

	async importText(text: string, section: DataSection): Promise<void> {
		if (text.length > MAX_IMPORT_TEXT_SIZE) {
			this.reportInvalid();
			return;
		}
		await (section === 'layouts' ? this.addLayouts(text) : this.restoreBackup(text));
	}

	mergePending(): void {
		const backup = this.pendingRestore();
		if (backup) {
			this.replaceData(mergeBackup(this.currentEntries(), backup));
		}
	}

	replacePending(): void {
		const backup = this.pendingRestore();
		if (backup) {
			this.replaceData(replaceWithBackup(this.currentEntries(), backup));
		}
	}

	cancelPending(): void {
		this.pendingRestore.set(undefined);
	}

	onRestoreClick(event: MouseEvent): void {
		if (event.target === this.restoreDialog().nativeElement) {
			this.cancelPending();
		}
	}

	reload(): void {
		window.location.reload();
	}

	private isShown(): boolean {
		return this.host.nativeElement.offsetParent !== null;
	}

	private async restoreBackup(text: string): Promise<void> {
		let entries: BackupEntries;
		try {
			entries = parseBackup(text);
		} catch (error) {
			log.warn(error);
			if (error instanceof NewerBackupError) {
				this.message.set({ key: 'DATA_NEWER', isError: true });
			} else {
				this.reportInvalid();
			}
			return;
		}
		this.message.set(undefined);
		if (hasMergeableResults(this.currentEntries())) {
			this.manualPaste.set(false);
			this.pendingRestore.set(entries);
			return;
		}
		if (await confirmAction(this.translate.instant('DATA_IMPORT_SURE'))) {
			this.replaceData(replaceWithBackup(this.currentEntries(), entries));
		}
	}

	private currentEntries(): BackupEntries {
		return readableEntries(this.storage.exportEntries());
	}

	private replaceData(entries: BackupEntries): void {
		this.pendingRestore.set(undefined);
		if (this.storage.replaceEntries(entries)) {
			this.reload();
		} else {
			this.message.set({ key: 'DATA_FAILED', isError: true });
		}
	}

	private async addLayouts(text: string): Promise<void> {
		try {
			await this.layoutService.get();
			const { ids, added, stored } = this.layoutService.importCustomLayouts(parseMahFormat(text.trim()).boards);
			if (ids.length === 0) {
				this.reportInvalid();
				return;
			}
			if (!stored) {
				this.message.set({ key: 'DATA_FAILED', isError: true });
				return;
			}
			this.manualPaste.set(false);
			this.message.set(added.length > 0 ? { key: 'DATA_LAYOUTS_ADDED', params: { count: added.length } } : { key: 'DATA_LAYOUTS_KNOWN' });
		} catch (error) {
			log.warn(error);
			this.reportInvalid();
		}
	}

	private reportInvalid(): void {
		this.message.set({ key: this.activeSection() === 'layouts' ? 'DATA_LAYOUTS_INVALID' : 'DATA_INVALID', isError: true });
	}

	private createText(): string {
		return createBackup(this.storage.exportEntries(), environment.version);
	}

	private activate(section: DataSection): void {
		this.activeSection.set(section);
		this.message.set(undefined);
		this.manualCopy.set(undefined);
		this.manualPaste.set(false);
		this.pendingRestore.set(undefined);
	}
}
