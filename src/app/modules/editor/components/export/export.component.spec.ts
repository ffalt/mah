import { NO_ERRORS_SCHEMA } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { ExportComponent } from './export.component';
import { LayoutService } from '../../../../service/layout.service';
import * as downloadModel from '../../../../model/download';
import type { EditLayout } from '../../model/edit-layout';
import { describe, it, beforeEach, expect, vi } from 'vitest';

const editLayout: EditLayout = {
	id: '',
	name: 'Test Layout',
	by: 'Author',
	category: 'Custom',
	mapping: [[0, 0, 0], [0, 2, 0], [0, 4, 0], [0, 6, 0]]
};

const mockLayoutService = {
	layouts: { items: [] },
	getPreview: vi.fn(),
	storeCustomLayouts: vi.fn(() => ({ added: ['id'], stored: true }))
};

describe('ExportComponent', () => {
	let component: ExportComponent;
	let fixture: ComponentFixture<ExportComponent>;
	let layoutService: typeof mockLayoutService;
	let translateService: TranslateService;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [ExportComponent],
			providers: [
				provideTranslateService(),
				{ provide: LayoutService, useValue: mockLayoutService }
			],
			schemas: [NO_ERRORS_SCHEMA]
		}).compileComponents();

		fixture = TestBed.createComponent(ExportComponent);
		layoutService = TestBed.inject(LayoutService) as unknown as typeof mockLayoutService;
		translateService = TestBed.inject(TranslateService);
	});

	const init = (layout: EditLayout = editLayout): void => {
		fixture.componentRef.setInput('layout', layout);
		component = fixture.componentInstance;
		fixture.detectChanges();
	};

	it('should create', () => {
		init();
		expect(component).toBeTruthy();
	});

	describe('update()', () => {
		it('sets filename with current format extension', () => {
			init();
			expect(component.filename()).toBe('test_layout.mah');
		});

		it('sets result as non-empty string', () => {
			init();
			expect(typeof component.result()).toBe('string');
			expect(component.result().length).toBeGreaterThan(0);
		});

		it('sets exportLayout with id and name', () => {
			init();
			expect(component.exportLayout()).toBeDefined();
			expect(component.exportLayout()?.name).toBe('Test Layout');
		});
	});

	describe('chooseFormat()', () => {
		it('changes format and updates filename extension', () => {
			init();
			const kyodaiFormat = component.exportFormats[1];
			component.chooseFormat(kyodaiFormat);
			expect(component.format()).toBe(kyodaiFormat);
			expect(component.filename()).toBe('test_layout.lay');
		});

		it('switches to kmahjongg format', () => {
			init();
			const kmahFormat = component.exportFormats[2];
			component.chooseFormat(kmahFormat);
			expect(component.format().ext).toBe('layout');
		});
	});

	describe('download()', () => {
		it('calls saveTextFile and emits savedEvent', async () => {
			init();
			const downloadSpy = vi.spyOn(downloadModel, 'saveTextFile').mockResolvedValue(true);
			const savedEvents: Array<boolean> = [];
			component.savedEvent.subscribe((isCalled: boolean) => {
				savedEvents.push(isCalled);
			});

			await component.download();

			expect(downloadSpy).toHaveBeenCalledWith(component.filename(), component.result(), component.format().type);
			expect(savedEvents).toHaveLength(1);
			expect(savedEvents[0]).toBe(true);
		});

		it('does not emit savedEvent when the save dialog was cancelled', async () => {
			init();
			vi.spyOn(downloadModel, 'saveTextFile').mockResolvedValue(false);
			const saved = vi.fn();
			component.savedEvent.subscribe(saved);

			await component.download();

			expect(saved).not.toHaveBeenCalled();
		});

		it('reports a failed export and does not emit savedEvent', async () => {
			init();
			vi.spyOn(downloadModel, 'saveTextFile').mockRejectedValue(new Error('disk full'));
			const alertSpy = vi.spyOn(window, 'alert').mockReturnValue(undefined);
			const saved = vi.fn();
			component.savedEvent.subscribe(saved);

			await component.download();

			expect(alertSpy).toHaveBeenCalledWith('DATA_FAILED');
			expect(saved).not.toHaveBeenCalled();
			alertSpy.mockRestore();
		});
	});

	describe('saveAsCopy()', () => {
		it('calls storeCustomLayouts, sets originalId, and emits savedEvent', () => {
			const layout = { ...editLayout };
			init(layout);
			const savedEvents: Array<boolean> = [];
			component.savedEvent.subscribe((isCalled: boolean) => {
				savedEvents.push(isCalled);
			});

			component.saveAsCopy();

			expect(layoutService.storeCustomLayouts).toHaveBeenCalledWith([component.exportLayout()], { replaced: [] });
			expect(layout.originalId).toBe(component.exportLayout()?.id);
			expect(savedEvents).toHaveLength(1);
			expect(savedEvents[0]).toBe(true);
		});

		it('shows alert and stores nothing when layout id matches a built-in item', () => {
			const layout = { ...editLayout };
			init(layout);
			const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
			vi.spyOn(translateService, 'instant').mockReturnValue('built-in exists');
			mockLayoutService.layouts = {
				items: [{ id: component.exportLayout()!.id, custom: false } as unknown as never]
			};
			const savedEvents: Array<boolean> = [];
			component.savedEvent.subscribe((isCalled: boolean) => {
				savedEvents.push(isCalled);
			});

			component.saveAsCopy();

			expect(alertSpy).toHaveBeenCalledWith('built-in exists');
			expect(layoutService.storeCustomLayouts).not.toHaveBeenCalled();
			expect(layout.originalId).toBeUndefined();
			expect(savedEvents).toHaveLength(0);
		});

		it('shows alert and reports no success when the layout was rejected as a duplicate', () => {
			const layout = { ...editLayout };
			mockLayoutService.layouts = { items: [] };
			init(layout);
			const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
			alertSpy.mockClear();
			layoutService.storeCustomLayouts.mockClear();
			vi.spyOn(translateService, 'instant').mockReturnValue('already saved');
			layoutService.storeCustomLayouts.mockReturnValueOnce({ added: [], stored: true });
			const savedEvents: Array<boolean> = [];
			component.savedEvent.subscribe((isCalled: boolean) => {
				savedEvents.push(isCalled);
			});

			component.saveAsCopy();

			expect(layoutService.storeCustomLayouts).toHaveBeenCalledWith([component.exportLayout()], { replaced: [] });
			expect(alertSpy).toHaveBeenCalledWith('already saved');
			expect(savedEvents).toHaveLength(0);
			expect(layout.originalId).toBeUndefined();
		});
	});

	describe('save()', () => {
		it('replaces the saved layout when not a built-in layout', () => {
			mockLayoutService.layouts = { items: [{ id: 'other-id', custom: false } as unknown as never] };
			const layout = { ...editLayout };
			init(layout);

			component.save();

			const id = component.exportLayout()?.id;
			expect(layoutService.storeCustomLayouts).toHaveBeenCalledWith([component.exportLayout()], { replaced: [id] });
		});

		it('replaces originalId as well if present', () => {
			mockLayoutService.layouts = { items: [] };
			const layout: EditLayout = { ...editLayout, originalId: 'original-id' };
			init(layout);

			component.save();

			const id = component.exportLayout()?.id;
			expect(layoutService.storeCustomLayouts).toHaveBeenCalledWith([component.exportLayout()], { replaced: [id, 'original-id'] });
		});

		it('shows alert and reports no success when the layout could not be stored', () => {
			mockLayoutService.layouts = { items: [] };
			const layout: EditLayout = { ...editLayout, originalId: 'original-id' };
			init(layout);
			const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
			vi.spyOn(translateService, 'instant').mockImplementation(key => key as string);
			layoutService.storeCustomLayouts.mockReturnValueOnce({ added: ['id'], stored: false });
			const saved = vi.fn();
			component.savedEvent.subscribe(saved);

			component.save();

			expect(alertSpy).toHaveBeenCalledWith('DATA_FAILED');
			expect(saved).not.toHaveBeenCalled();
			expect(layout.originalId).toBe('original-id');
		});

		it('shows alert and returns when layout id matches a built-in item', () => {
			init();
			layoutService.storeCustomLayouts.mockClear();
			const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
			vi.spyOn(translateService, 'instant').mockReturnValue('built-in exists');
			const exportId = component.exportLayout()!.id;
			mockLayoutService.layouts = {
				items: [{ id: exportId, custom: false } as unknown as never]
			};

			component.save();

			expect(alertSpy).toHaveBeenCalledWith('built-in exists');
			expect(layoutService.storeCustomLayouts).not.toHaveBeenCalled();
		});
	});
});
