import { ChangeDetectorRef, Component, type OnChanges, type OnDestroy, type SimpleChanges, inject, input, output, signal } from '@angular/core';
import type { Layout } from '../../../../model/types';
import { confirmAction } from '../../../../model/confirm';
import { LayoutService } from '../../../../service/layout.service';
import { WorkerService } from '../../../../service/worker.service';
import { LayoutPreviewComponent } from '../../../../components/layout-preview/layout-preview.component';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { IconDeleteComponent } from '../../../../components/icons/icon-delete.component';
import { IconExecuteComponent } from '../../../../components/icons/icon-execute.component';

@Component({
	selector: 'app-manager-component',
	templateUrl: './manager.component.html',
	styleUrls: ['./manager.component.scss'],
	imports: [LayoutPreviewComponent, TranslatePipe, IconDeleteComponent, IconExecuteComponent]
})
export class ManagerComponent implements OnChanges, OnDestroy {
	readonly inputLayouts = input<Array<Layout>>();
	readonly editEvent = output<Layout>();
	readonly layouts = signal<Array<Layout>>([]);
	readonly test = signal<{ [key: string]: { win: number; fail: number; msg?: string } | undefined }>({});
	readonly sortColumn = signal(1);
	readonly sortDesc = signal(true);
	readonly showBuiltIn = signal(false);
	worker?: Worker;
	readonly layoutService = inject(LayoutService);
	readonly workerService = inject(WorkerService);
	readonly translate = inject(TranslateService);
	private readonly changeDetector = inject(ChangeDetectorRef);

	constructor() {
		this.update();
	}

	ngOnChanges(changes: SimpleChanges): void {
		if (changes.inputLayouts) {
			this.update();
		}
	}

	ngOnDestroy(): void {
		this.stopWorker();
	}

	editLayout(layout: Layout): void {
		this.editEvent.emit(layout);
	}

	toggleBuiltIn() {
		this.showBuiltIn.set(!this.showBuiltIn());
		this.update();
	}

	activateSortBy(column: number): void {
		if (this.sortColumn() === column) {
			this.sortDesc.set(!this.sortDesc());
		}
		this.sortBy(column);
	}

	clickSortBy(_event: MouseEvent, column: number) {
		this.activateSortBy(column);
	}

	update() {
		const inputLayouts = this.inputLayouts();
		if (!inputLayouts) {
			return;
		}
		let layouts = [...inputLayouts].sort((a, b) => a.name.localeCompare(b.name));
		if (!this.showBuiltIn()) {
			layouts = layouts.filter(l => l.custom);
		}
		this.layouts.set(layouts);
		this.sortBy(this.sortColumn());
	}

	async removeCustomLayout(event: MouseEvent, layout: Layout): Promise<void> {
		event.stopPropagation();
		if (!await confirmAction(this.translate.instant('CUSTOM_LAYOUT_DELETE_SURE'))) {
			return;
		}
		this.layoutService.removeCustomLayout([layout.id]);
		this.update();
		this.changeDetector.markForCheck();
	}

	async removeCustomLayouts(event: MouseEvent): Promise<void> {
		event.stopPropagation();
		if (!await confirmAction(this.translate.instant('EDITOR_CUSTOM_LAYOUT_DELETE_ALL_SURE'))) {
			return;
		}
		this.layoutService.removeAllCustomLayouts();
		this.update();
		this.changeDetector.markForCheck();
	}

	sortBy(column: number) {
		this.sortColumn.set(column);
		const sortDesc = this.sortDesc();
		this.layouts.set([...this.layouts()].sort((a, b) => {
			let result: number;
			switch (column) {
				case 1: {
					result = a.name.localeCompare(b.name);
					break;
				}
				case 2: {
					result = (a.by ?? '').localeCompare((b.by ?? ''));
					break;
				}
				case 3: {
					result = (a.category ?? '').localeCompare((b.category ?? ''));
					break;
				}
				case 4: {
					result = a.mapping.length - b.mapping.length;
					break;
				}
				default: {
					result = 0;
				}
			}
			return (sortDesc ? 1 : -1) * result;
		}));
	}

	stopWorker(): void {
		this.worker?.terminate();
		this.worker = undefined;
	}

	testLayout(event: MouseEvent, layout: Layout): void {
		event.stopPropagation();
		this.stopWorker();
		this.startTestLayout(layout);
	}

	startTestLayout(layout: Layout, callback?: () => void): void {
		this.test.update(test => ({ ...test, [layout.id]: undefined }));
		let finished = false;
		const worker = this.workerService.solve(layout.mapping, 10, progress => {
			this.test.update(test => ({ ...test, [layout.id]: { win: progress[0], fail: progress[1] } }));
		}, finish => {
			finished = true;
			this.test.update(test => ({ ...test, [layout.id]: { win: finish[0], fail: finish[1] } }));
			this.worker = undefined;
			if (callback) {
				callback();
			}
		});
		if (!finished) {
			this.worker = worker;
		}
	}

	testLayouts(_event: MouseEvent): void {
		this.stopWorker();
		this.testNextLayout();
	}

	testNextLayout(): void {
		const next = this.layouts().find(l => !this.test()[l.id]);
		if (next) {
			this.startTestLayout(next, () => {
				this.testNextLayout();
			});
		}
	}
}
