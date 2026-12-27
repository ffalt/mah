import { Component, type OnChanges, type OnInit, type SimpleChanges, inject, input, output, signal } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import type { Layout, LoadLayout } from '../../../../model/types';
import { LayoutService } from '../../../../service/layout.service';
import { generateExportKmahjongg, generateExportKyodai, generateExportLayout, generateExportMah } from '../../model/export';
import { saveTextFile } from '../../../../model/download';
import { log } from '../../../../model/log';
import type { EditLayout } from '../../model/edit-layout';
import { LayoutPreviewComponent } from '../../../../components/layout-preview/layout-preview.component';

interface Format {
	name: string;
	label: string;
	ext: string;
	func: (layout: Layout) => string;
	type: string;
}

const EXPORT_FORMATS = [
	{
		name: 'Mah',
		label: 'EDITOR_FORMAT_MAH',
		ext: 'mah',
		func: generateExportMah,
		type: 'text/json'
	},
	{
		name: 'Kyodai',
		label: 'EDITOR_FORMAT_KYODAI',
		ext: 'lay',
		func: generateExportKyodai,
		type: 'text/lay'
	},
	{
		name: 'Kmahjongg',
		label: 'EDITOR_FORMAT_KMAHJONGG',
		ext: 'layout',
		func: generateExportKmahjongg,
		type: 'text/layout'
	}
];

@Component({
	selector: 'app-editor-export-component',
	templateUrl: './export.component.html',
	styleUrls: ['./export.component.scss'],
	imports: [LayoutPreviewComponent, TranslatePipe]
})
export class ExportComponent implements OnInit, OnChanges {
	readonly layout = input.required<EditLayout>();
	readonly savedEvent = output<boolean>();
	readonly exportFormats: Array<Format> = EXPORT_FORMATS;
	readonly format = signal<Format>(this.exportFormats[0]);
	readonly exportLayout = signal<LoadLayout | undefined>(undefined);
	readonly result = signal('');
	readonly filename = signal('');
	readonly translate = inject(TranslateService);
	readonly layoutService = inject(LayoutService);

	ngOnInit(): void {
		if (this.layout()) {
			this.update();
		}
	}

	ngOnChanges(changes: SimpleChanges): void {
		if (changes.layout) {
			this.update();
		}
	}

	saveAsCopy(): void {
		const exportLayout = this.exportLayout();
		if (exportLayout) {
			this.store(exportLayout, []);
		}
	}

	save(): void {
		const exportLayout = this.exportLayout();
		if (!exportLayout) {
			return;
		}
		const replaced = [exportLayout.id];
		const originalId = this.layout().originalId;
		if (originalId) {
			replaced.push(originalId);
		}
		this.store(exportLayout, replaced);
	}

	chooseFormat(ef: Format): void {
		this.format.set(ef);
		this.update();
	}

	async download(): Promise<void> {
		try {
			if (await saveTextFile(this.filename(), this.result(), this.format().type)) {
				this.savedEvent.emit(true);
			}
		} catch (error) {
			log.error('exporting the layout failed', error);
			alert(this.translate.instant('DATA_FAILED'));
		}
	}

	updateFileName(): void {
		const layoutName = this.layout().name.toLocaleLowerCase().replace(/ /g, '_');
		this.filename.set(`${layoutName}.${this.format().ext}`);
	}

	updateName(value: string): void {
		this.layout().name = value;
		this.updateFileName();
		this.updatePreview();
	}

	updateCat(value: string): void {
		this.layout().category = value;
		this.updatePreview();
	}

	updateBy(value: string): void {
		this.layout().by = value;
		this.updatePreview();
	}

	updatePreview(): void {
		const layout = this.layout();
		this.result.set(this.format().func(layout));
		this.exportLayout.set(generateExportLayout(layout));
	}

	update(): void {
		this.updateFileName();
		this.updatePreview();
	}

	private store(exportLayout: LoadLayout, replaced: Array<string>): void {
		if (this.blockedByBuiltIn(exportLayout.id)) {
			return;
		}
		const { added, stored } = this.layoutService.storeCustomLayouts([exportLayout], { replaced });
		if (!stored || added.length === 0) {
			alert(this.translate.instant(stored ? 'EDITOR_CUSTOM_EXISTS' : 'DATA_FAILED'));
			return;
		}
		this.layout().originalId = exportLayout.id;
		this.savedEvent.emit(true);
	}

	private blockedByBuiltIn(id: string): boolean {
		if (this.layoutService.layouts.items.some(l => !l.custom && l.id === id)) {
			alert(this.translate.instant('EDITOR_BUILD_IN_EXISTS'));
			return true;
		}
		return false;
	}
}
