import { NO_ERRORS_SCHEMA } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { LayoutService } from '../../../../service/layout.service';
import * as exportModule from '../../model/export';
import { EditorComponent } from './editor.component';
import type { Layout } from '../../../../model/types';
import { describe, beforeEach, it, expect, vi } from 'vitest';

const downloadMahLayoutsSpy = vi.spyOn(exportModule, 'downloadMahLayouts');

const mockLayoutService = {
	layouts: { items: [] as Array<Layout> }
};

describe('EditorComponent', () => {
	let component: EditorComponent;
	let fixture: ComponentFixture<EditorComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [EditorComponent],
			providers: [
				provideTranslateService(),
				{ provide: LayoutService, useValue: mockLayoutService }
			],
			schemas: [NO_ERRORS_SCHEMA]
		}).compileComponents();
	});

	beforeEach(() => {
		fixture = TestBed.createComponent(EditorComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('should create with mode manager', () => {
		expect(component).toBeTruthy();
		expect(component.mode()).toBe('manager');
	});

	describe('handleKeyDownEvent', () => {
		const pressE = (target?: EventTarget): KeyboardEvent => {
			const event = new KeyboardEvent('keydown', { key: 'e', cancelable: true });
			if (target) {
				Object.defineProperty(event, 'target', { value: target });
			}
			component.handleKeyDownEvent(event);
			return event;
		};

		it('closes the editor from the manager', () => {
			const listener = vi.fn();
			component.closeEvent.subscribe(listener);
			expect(pressE().defaultPrevented).toBe(true);
			expect(listener).toHaveBeenCalledTimes(1);
		});

		it('closes the editor from the import screen', () => {
			const listener = vi.fn();
			component.closeEvent.subscribe(listener);
			component.mode.set('import');
			pressE();
			expect(listener).toHaveBeenCalledTimes(1);
		});

		it('does nothing while a layout is being edited, so unsaved work is never discarded silently', () => {
			const listener = vi.fn();
			component.closeEvent.subscribe(listener);
			component.mode.set('edit');
			expect(pressE().defaultPrevented).toBe(false);
			expect(listener).not.toHaveBeenCalled();
		});

		it('does not react while typing into a form control', () => {
			const listener = vi.fn();
			component.closeEvent.subscribe(listener);
			pressE(document.createElement('input'));
			expect(listener).not.toHaveBeenCalled();
		});

		it('ignores every other key', () => {
			const listener = vi.fn();
			component.closeEvent.subscribe(listener);
			for (const key of ['t', 'm', 'u', 'n', 'p', ' ', 'Escape', 'E']) {
				component.handleKeyDownEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
			}
			expect(listener).not.toHaveBeenCalled();
		});
	});

	describe('close', () => {
		it('should emit closeEvent when in manager mode', async () => {
			const listener = vi.fn();
			component.closeEvent.subscribe(listener);
			await component.close();
			expect(listener).toHaveBeenCalledTimes(1);
		});

		it('should set mode to manager when in edit mode with no layout', async () => {
			component.mode.set('edit');
			component.layout.set(undefined);
			await component.close();
			expect(component.mode()).toBe('manager');
		});

		it('should set mode to manager when edit has no unsaved changes', async () => {
			component.mode.set('edit');
			component.layout.set({
				id: '',
				originalId: 'test',
				name: 'Test',
				by: '',
				category: 'Custom',
				mapping: []
			});
			await component.close();
			expect(component.mode()).toBe('manager');
		});
	});

	describe('close with unsaved changes', () => {
		it.each([[false, 'edit'], [true, 'manager']])('should wait for an async confirmation answering %s', async (answer, mode) => {
			vi.spyOn(window, 'confirm').mockReturnValue(Promise.resolve(answer) as unknown as boolean);
			Object.defineProperty(component, 'layoutComponent', { value: () => ({ hasChanged: true }) });
			component.mode.set('edit');
			component.layout.set({ id: '', originalId: 'test', name: 'Test', by: '', category: 'Custom', mapping: [] });

			await component.close();

			expect(component.mode()).toBe(mode);
		});
	});

	describe('editLayout', () => {
		it('should set mode to edit and populate layout from a custom layout', () => {
			const layout: Layout = {
				id: 'abc',
				name: 'My Layout',
				by: 'Author',
				category: 'Classic',
				custom: true,
				mapping: [[0, 1, 2]]
			};
			component.editLayout(layout);
			expect(component.mode()).toBe('edit');
			expect(component.layout()).toBeDefined();
			expect(component.layout()?.originalId).toBe('abc');
			expect(component.layout()?.name).toBe('My Layout');
			expect(component.layout()?.by).toBe('Author');
			expect(component.layout()?.category).toBe('Classic');
			expect(component.layout()?.mapping).toHaveLength(1);
		});

		it('should default category to Custom for non-custom layout', () => {
			const layout: Layout = {
				id: 'xyz',
				name: 'Layout',
				by: '',
				category: 'Classic',
				custom: false,
				mapping: []
			};
			component.editLayout(layout);
			expect(component.layout()?.category).toBe('Custom');
		});
	});

	describe('newLayout', () => {
		it('should create an empty edit layout', () => {
			const translate = TestBed.inject(TranslateService);
			translate.setTranslation('en', { EDITOR_LAYOUT_NEW_NAME: 'New Board' });
			translate.use('en');
			component.newLayout();
			expect(component.mode()).toBe('edit');
			expect(component.layout()?.name).toBe('New Board');
			expect(component.layout()?.mapping).toHaveLength(0);
			expect(component.layout()?.category).toBe('Custom');
		});
	});

	describe('onDragFiles', () => {
		it('should set mode to import', () => {
			component.onDragFiles();
			expect(component.mode()).toBe('import');
		});
	});

	describe('onDropFiles', () => {
		it('should do nothing', () => {
			expect(() => {
				component.onDropFiles();
			}).not.toThrow();
			expect(component.mode()).toBe('manager');
		});
	});

	describe('exportLayouts', () => {
		it('should call downloadMahLayouts with layout items', async () => {
			downloadMahLayoutsSpy.mockResolvedValue(true);
			const items: Array<Layout> = [{ id: '1', name: 'L', category: 'Cat', mapping: [] }];
			mockLayoutService.layouts.items = items;
			await component.exportLayouts();
			expect(downloadMahLayoutsSpy).toHaveBeenCalledWith(items);
		});

		it('should report a failed export', async () => {
			downloadMahLayoutsSpy.mockRejectedValue(new Error('disk full'));
			const alertSpy = vi.spyOn(window, 'alert').mockReturnValue(undefined);

			await component.exportLayouts();

			expect(alertSpy).toHaveBeenCalledWith('DATA_FAILED');
			alertSpy.mockRestore();
		});
	});
});
