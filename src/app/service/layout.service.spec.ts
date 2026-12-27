import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { LayoutService } from './layout.service';
import { LocalstorageService } from './localstorage.service';
import * as mappingModule from '../model/mapping';
import * as layoutSvgModule from '../model/layout-svg';
import type { CompactMapping, Layout, LoadLayout, Mapping, SafeUrlSVG } from '../model/types';
import { type Mocked, describe, beforeEach, it, expect, vi } from 'vitest';

const mockMapping = {
	expandMapping: vi.spyOn(mappingModule, 'expandMapping'),
	mappingToID: vi.spyOn(mappingModule, 'mappingToID')
};
const mockLayoutSvg = {
	generateBase64SVG: vi.spyOn(layoutSvgModule, 'generateBase64SVG')
};

describe('LayoutService', () => {
	let service: LayoutService;
	let mockHttpClient: Mocked<HttpClient>;
	let mockDomSanitizer: Mocked<DomSanitizer>;
	let mockLocalstorageService: Mocked<LocalstorageService>;

	beforeEach(() => {
		// Create mocks for dependencies
		mockHttpClient = {
			get: vi.fn()
		} as unknown as Mocked<HttpClient>;

		mockDomSanitizer = {
			bypassSecurityTrustUrl: vi.fn()
		} as unknown as Mocked<DomSanitizer>;

		mockLocalstorageService = {
			getCustomLayouts: vi.fn(),
			storeCustomLayouts: vi.fn().mockReturnValue(true),
			getSettings: vi.fn(),
			storeSettings: vi.fn(),
			getState: vi.fn(),
			storeState: vi.fn(),
			getScore: vi.fn(),
			storeScore: vi.fn()
		} as unknown as Mocked<LocalstorageService>;

		// Configure TestBed
		TestBed.configureTestingModule({
			providers: [
				LayoutService,
				{ provide: HttpClient, useValue: mockHttpClient },
				{ provide: DomSanitizer, useValue: mockDomSanitizer },
				{ provide: LocalstorageService, useValue: mockLocalstorageService }
			]
		});

		service = TestBed.inject(LayoutService);
	});

	describe('initialization', () => {
		it('should be created', () => {
			expect(service).toBeTruthy();
		});

		it('should initialize with empty layouts', () => {
			expect(service.layouts).toEqual({ items: [] });
			expect(service.loaded).toBe(false);
			expect(service.selectLayoutID).toBeUndefined();
		});
	});

	describe('static layout2loadLayout', () => {
		it('should convert a layout to a load layout', () => {
			// Arrange
			const layout: Layout = {
				id: 'test-id',
				name: 'Test Layout',
				by: 'Test Author',
				category: 'Test Category',
				mapping: [[0, 0, 0]]
			};
			const compactMapping: CompactMapping = [[0, [[0, 0]]]];

			// Act
			const result = LayoutService.layout2loadLayout(layout, compactMapping);

			// Assert
			expect(result).toEqual({
				id: 'test-id',
				name: 'Test Layout',
				by: 'Test Author',
				cat: 'Test Category',
				map: compactMapping
			});
		});
	});

	describe('get', () => {
		it('should return cached layouts if already loaded', async () => {
			// Arrange
			service.loaded = true;
			service.layouts = { items: [{ id: 'test', name: 'Test', category: 'Test', mapping: [] }] };

			// Act
			const result = await service.get();

			// Assert
			expect(result).toBe(service.layouts);
			expect(mockHttpClient.get).not.toHaveBeenCalled();
		});

		it('should load layouts from server and custom layouts', async () => {
			// Arrange
			const serverLayouts: Array<LoadLayout> = [
				{ id: 'server1', name: 'Server 1', cat: 'Category 1', map: [[0, [[0, 0]]]] }
			];
			const customLayouts: Array<LoadLayout> = [
				{ id: 'custom1', name: 'Custom 1', cat: 'Category 2', map: [[0, [[0, 0]]]] }
			];
			const expandedMapping: Mapping = [[0, 0, 0]];
			const safeUrl = 'data:image/svg+xml;base64,...' as SafeUrlSVG;

			mockHttpClient.get.mockReturnValue(of(serverLayouts));
			mockLocalstorageService.getCustomLayouts.mockReturnValue(customLayouts);
			mockMapping.expandMapping.mockReturnValue(expandedMapping);
			mockLayoutSvg.generateBase64SVG.mockReturnValue('data:image/svg+xml;base64,...');
			mockDomSanitizer.bypassSecurityTrustUrl.mockReturnValue(safeUrl);

			// Act
			const result = await service.get();

			// Assert
			expect(result.items).toHaveLength(2);
			expect(result.items[0].id).toBe('server1');
			expect(result.items[0].custom).toBeUndefined();
			expect(result.items[1].id).toBe('custom1');
			expect(result.items[1].custom).toBe(true);
			expect(service.loaded).toBe(true);
			expect(mockHttpClient.get).toHaveBeenCalledWith('assets/data/boards.json');
			expect(mockLocalstorageService.getCustomLayouts).toHaveBeenCalled();
		});

		it('should handle HTTP error gracefully and return custom layouts only', async () => {
			// Arrange
			const customLayouts: Array<LoadLayout> = [
				{ id: 'custom1', name: 'Custom 1', cat: 'Category 1', map: [[0, [[0, 0]]]] }
			];
			const expandedMapping: Mapping = [[0, 0, 0]];
			const safeUrl = 'data:image/svg+xml;base64,...' as SafeUrlSVG;

			const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {
				// nop
			});

			mockHttpClient.get.mockReturnValue(throwError(() => new Error('Network error')));
			mockLocalstorageService.getCustomLayouts.mockReturnValue(customLayouts);
			mockMapping.expandMapping.mockReturnValue(expandedMapping);
			mockLayoutSvg.generateBase64SVG.mockReturnValue('data:image/svg+xml;base64,...');
			mockDomSanitizer.bypassSecurityTrustUrl.mockReturnValue(safeUrl);

			// Act
			const result = await service.get();

			// Assert
			expect(result.items).toHaveLength(1);
			expect(result.items[0].id).toBe('custom1');
			expect(result.items[0].custom).toBe(true);
			// a failed request must NOT be cached as loaded, so the next get() retries
			expect(service.loaded).toBe(false);
			expect(consoleErrorSpy).toHaveBeenCalled();
			expect(mockLocalstorageService.getCustomLayouts).toHaveBeenCalled();

			// Retry: the built-in layouts become available once the request succeeds
			mockHttpClient.get.mockReturnValue(of([{ id: 'server1', name: 'Server 1', cat: 'Category 1', map: [[0, [[0, 0]]]] }]));
			const retry = await service.get();
			expect(retry.items.some(l => l.id === 'server1')).toBe(true);
			expect(service.loaded).toBe(true);
		});

		// a stored layout whose mapping cannot be expanded used to reject get(), which left the app on its splash screen
		it('should skip a layout that cannot be expanded and keep the rest of the list', async () => {
			mockHttpClient.get.mockReturnValue(of([
				{ id: 'server1', name: 'Server 1', cat: 'Category 1', map: [[0, [[0, 0]]]] }
			]));
			mockLocalstorageService.getCustomLayouts.mockReturnValue([
				{ id: 'broken', name: 'Broken', cat: 'Category 2', map: ['junk'] as unknown as CompactMapping },
				{ id: 'custom1', name: 'Custom 1', cat: 'Category 2', map: [[0, [[0, 0]]]] }
			]);

			const result = await service.get();

			expect(result.items.map(item => item.id)).toEqual(['server1', 'custom1']);
			expect(service.loaded).toBe(true);
		});
	});

	describe('removeAllCustomLayouts', () => {
		it('should remove all custom layouts', () => {
			// Arrange
			service.layouts = {
				items: [
					{ id: 'server1', name: 'Server 1', category: 'Category 1', mapping: [], custom: false },
					{ id: 'custom1', name: 'Custom 1', category: 'Category 2', mapping: [], custom: true }
				]
			};

			// Act
			service.removeAllCustomLayouts();

			// Assert
			expect(service.layouts.items).toHaveLength(1);
			expect(service.layouts.items[0].id).toBe('server1');
			expect(mockLocalstorageService.storeCustomLayouts).toHaveBeenCalledWith();
		});
	});

	describe('removeCustomLayout', () => {
		it('should remove specific custom layouts', () => {
			// Arrange
			service.layouts = {
				items: [
					{ id: 'server1', name: 'Server 1', category: 'Category 1', mapping: [] },
					{ id: 'custom1', name: 'Custom 1', category: 'Category 2', mapping: [], custom: true },
					{ id: 'custom2', name: 'Custom 2', category: 'Category 2', mapping: [], custom: true }
				]
			};
			mockLocalstorageService.getCustomLayouts.mockReturnValue([
				{ id: 'custom1', name: 'Custom 1', cat: 'Category 2', map: [] },
				{ id: 'custom2', name: 'Custom 2', cat: 'Category 2', map: [] }
			]);

			// Act
			service.removeCustomLayout(['custom1']);

			// Assert
			expect(service.layouts.items).toHaveLength(2);
			expect(service.layouts.items[0].id).toBe('server1');
			expect(service.layouts.items[1].id).toBe('custom2');
			expect(mockLocalstorageService.storeCustomLayouts).toHaveBeenCalledWith([
				{ id: 'custom2', name: 'Custom 2', cat: 'Category 2', map: [] }
			]);
		});

		it('should handle removing all custom layouts', () => {
			// Arrange
			service.layouts = {
				items: [
					{ id: 'server1', name: 'Server 1', category: 'Category 1', mapping: [] },
					{ id: 'custom1', name: 'Custom 1', category: 'Category 2', mapping: [], custom: true }
				]
			};
			mockLocalstorageService.getCustomLayouts.mockReturnValue([
				{ id: 'custom1', name: 'Custom 1', cat: 'Category 2', map: [] }
			]);

			// Act
			service.removeCustomLayout(['custom1']);

			// Assert
			expect(service.layouts.items).toHaveLength(1);
			expect(service.layouts.items[0].id).toBe('server1');
			expect(mockLocalstorageService.storeCustomLayouts).toHaveBeenCalledWith(undefined);
		});
	});

	describe('expandLayout', () => {
		it('should expand a layout with provided ID', () => {
			// Arrange
			const loadLayout: LoadLayout = {
				id: 'test-id',
				name: 'Test Layout',
				by: 'Test Author',
				cat: 'Test Category',
				map: [[0, [[0, 0]]]]
			};
			const expandedMapping: Mapping = [[0, 0, 0]];

			mockMapping.expandMapping.mockReturnValue(expandedMapping);
			mockLayoutSvg.generateBase64SVG.mockClear();

			// Act
			const result = service.expandLayout(loadLayout);

			// Assert
			expect(result).toEqual({
				id: 'test-id',
				name: 'Test Layout',
				by: 'Test Author',
				category: 'Test Category',
				mapping: expandedMapping,
				custom: undefined
			});
			expect(mockMapping.expandMapping).toHaveBeenCalledWith(loadLayout.map);
			// previews are generated lazily via getPreview, not on expand
			expect(mockLayoutSvg.generateBase64SVG).not.toHaveBeenCalled();
		});

		it('should generate ID if not provided', () => {
			// Arrange
			const loadLayout: LoadLayout = {
				id: '',
				name: 'Test Layout',
				cat: 'Test Category',
				map: [[0, [[0, 0]]]]
			};
			const expandedMapping: Mapping = [[0, 0, 0]];
			const safeUrl = 'data:image/svg+xml;base64,...' as SafeUrlSVG;
			const generatedId = 'generated-id';

			mockMapping.expandMapping.mockReturnValue(expandedMapping);
			mockMapping.mappingToID.mockReturnValue(generatedId);
			mockLayoutSvg.generateBase64SVG.mockReturnValue('data:image/svg+xml;base64,...');
			mockDomSanitizer.bypassSecurityTrustUrl.mockReturnValue(safeUrl);

			// Act
			const result = service.expandLayout(loadLayout);

			// Assert
			expect(result.id).toBe(generatedId);
			expect(mockMapping.mappingToID).toHaveBeenCalledWith(expandedMapping);
		});

		it('should set custom flag if provided', () => {
			// Arrange
			const loadLayout: LoadLayout = {
				id: 'test-id',
				name: 'Test Layout',
				cat: 'Test Category',
				map: [[0, [[0, 0]]]]
			};
			const expandedMapping: Mapping = [[0, 0, 0]];
			const safeUrl = 'data:image/svg+xml;base64,...' as SafeUrlSVG;

			mockMapping.expandMapping.mockReturnValue(expandedMapping);
			mockLayoutSvg.generateBase64SVG.mockReturnValue('data:image/svg+xml;base64,...');
			mockDomSanitizer.bypassSecurityTrustUrl.mockReturnValue(safeUrl);

			// Act
			const result = service.expandLayout(loadLayout, true);

			// Assert
			expect(result.custom).toBe(true);
		});

		it.each([
			['missing', undefined, 'Classic'],
			['empty', '', 'Classic'],
			['only whitespace', ' '.repeat(3), 'Classic'],
			['padded', '  Shapes  ', 'Shapes'],
			['a real name', 'Animals', 'Animals']
		])('falls back to Classic for a %s category', (_reason, cat, expected) => {
			const result = service.expandLayout({ id: 'x', name: 'X', cat, map: [] } as LoadLayout, true);

			expect(result.category).toBe(expected);
		});
	});

	describe('loadCustomLayouts', () => {
		it('should load custom layouts from storage', () => {
			// Arrange
			const customLayouts: Array<LoadLayout> = [
				{ id: 'custom1', name: 'Custom 1', cat: 'Category 1', map: [] }
			];
			mockLocalstorageService.getCustomLayouts.mockReturnValue(customLayouts);

			// Act
			const result = service.loadCustomLayouts();

			// Assert
			expect(result).toBe(customLayouts);
			expect(mockLocalstorageService.getCustomLayouts).toHaveBeenCalled();
		});

		it('should return empty array if no custom layouts', () => {
			// Arrange
			mockLocalstorageService.getCustomLayouts.mockReturnValue(undefined);

			// Act
			const result = service.loadCustomLayouts();

			// Assert
			expect(result).toEqual([]);
			expect(mockLocalstorageService.getCustomLayouts).toHaveBeenCalled();
		});
	});

	describe('importCustomLayouts', () => {
		const custom = (id: string): LoadLayout => ({ id, name: id, map: [[0, [[0, 0]]]] });

		it('should add only layouts that are neither built-in, stored nor listed twice', () => {
			service.layouts.items = [service.expandLayout(custom('built-in')), service.expandLayout(custom('stored'), true)];
			mockLocalstorageService.getCustomLayouts.mockReturnValue([custom('stored')]);

			const result = service.importCustomLayouts([custom('built-in'), custom('stored'), custom('new'), custom('new')]);

			expect(result).toEqual({ ids: ['built-in', 'stored', 'new', 'new'], added: ['new'], stored: true });
			expect(service.layouts.items.map(layout => layout.id)).toEqual(['built-in', 'stored', 'new']);
		});
	});

	describe('storeCustomLayouts', () => {
		describe('when the storage is full', () => {
			const layout = (id: string): LoadLayout => ({ id, name: id, map: [[0, [[0, 0]]]] });

			beforeEach(() => {
				service.layouts.items = [service.expandLayout(layout('old'), true)];
				mockLocalstorageService.getCustomLayouts.mockReturnValue([layout('old')]);
				mockLocalstorageService.storeCustomLayouts.mockReturnValue(false);
			});

			it('should keep the layout that was to be replaced', () => {
				expect(service.storeCustomLayouts([layout('new')], { replaced: ['old'] }).stored).toBe(false);
				expect(mockLocalstorageService.storeCustomLayouts).toHaveBeenCalledTimes(1);
				expect(service.layouts.items.map(item => item.id)).toEqual(['old']);
			});

			it('should keep layouts opened from a link playable for the session', () => {
				expect(service.importCustomLayouts([layout('new')], true).stored).toBe(false);
				expect(service.layouts.items.map(item => item.id)).toEqual(['old', 'new']);
			});
		});

		it('should replace a stored layout in one write', () => {
			const layout = (id: string): LoadLayout => ({ id, name: id, map: [[0, [[0, 0]]]] });
			service.layouts.items = [service.expandLayout(layout('old'), true)];
			mockLocalstorageService.getCustomLayouts.mockReturnValue([layout('old')]);

			service.storeCustomLayouts([layout('new')], { replaced: ['old'] });

			expect(mockLocalstorageService.storeCustomLayouts.mock.calls).toEqual([[[layout('new')]]]);
			expect(service.layouts.items.map(item => item.id)).toEqual(['new']);
		});

		it('should store custom layouts and update layouts', () => {
			// Arrange
			service.layouts = { items: [{ id: 'server1', name: 'Server 1', category: 'Category 1', mapping: [] }] };
			const customLayouts: Array<LoadLayout> = [];
			mockLocalstorageService.getCustomLayouts.mockReturnValue(customLayouts);

			const newCustomLayouts: Array<LoadLayout> = [
				{ id: 'custom1', name: 'Custom 1', cat: 'Category 2', map: [[0, [[0, 0]]]] }
			];
			const expandedLayout: Layout = {
				id: 'custom1',
				name: 'Custom 1',
				category: 'Category 2',
				mapping: [[0, 0, 0]],
				custom: true
			};

			// Mock expandLayout
			vi.spyOn(service, 'expandLayout').mockReturnValue(expandedLayout);

			// Act
			const { added } = service.storeCustomLayouts(newCustomLayouts);

			// Assert
			expect(added).toHaveLength(1);
			expect(mockLocalstorageService.storeCustomLayouts).toHaveBeenCalledWith(newCustomLayouts);
			expect(service.layouts.items).toHaveLength(2);
			expect(service.layouts.items[1]).toBe(expandedLayout);
			expect(service.expandLayout).toHaveBeenCalledWith(newCustomLayouts[0], true);
		});

		// "save as copy" is wired to its own button and can be pressed repeatedly; without
		// a check the same layout lands in storage and in the picker twice under one id
		it('should skip a layout whose id is already stored', () => {
			service.layouts = { items: [] };
			const stored: Array<LoadLayout> = [{ id: 'dup', name: 'Dup', map: [[0, [[0, 0]]]] }];
			mockLocalstorageService.getCustomLayouts.mockReturnValue(stored);

			const { added } = service.storeCustomLayouts([{ id: 'dup', name: 'Dup', map: [[0, [[0, 0]]]] }]);

			expect(added).toHaveLength(0);
			expect(mockLocalstorageService.storeCustomLayouts).not.toHaveBeenCalled();
			expect(service.layouts.items).toHaveLength(0);
		});

		it('should still import when a layout already in storage cannot be expanded', () => {
			service.layouts = { items: [] };
			mockLocalstorageService.getCustomLayouts.mockReturnValue([
				{ id: 'broken', name: 'Broken', map: ['junk'] as unknown as CompactMapping }
			]);

			const { added } = service.storeCustomLayouts([{ id: 'fresh', name: 'Fresh', map: [[0, [[0, 0]]]] }]);

			expect(added).toHaveLength(1);
			expect(service.layouts.items.map(layout => layout.id)).toEqual(['fresh']);
		});

		it('should keep only the first of several incoming layouts sharing an id', () => {
			service.layouts = { items: [] };
			mockLocalstorageService.getCustomLayouts.mockReturnValue([]);

			const { added } = service.storeCustomLayouts([
				{ id: 'twin', name: 'One', map: [[0, [[0, 0]]]] },
				{ id: 'twin', name: 'Two', map: [[0, [[0, 0]]]] },
				{ id: 'other', name: 'Other', map: [[0, [[2, 0]]]] }
			]);

			expect(added).toHaveLength(2);
			const written = mockLocalstorageService.storeCustomLayouts.mock.calls[0][0] as Array<LoadLayout>;
			expect(written.map(layout => layout.id)).toEqual(['twin', 'other']);
			expect(service.layouts.items).toHaveLength(2);
		});

		it('should still append layouts with new ids', () => {
			service.layouts = { items: [] };
			mockLocalstorageService.getCustomLayouts.mockReturnValue([{ id: 'a', name: 'A', map: [[0, [[0, 0]]]] }]);

			service.storeCustomLayouts([{ id: 'b', name: 'B', map: [[0, [[2, 0]]]] }]);

			const written = mockLocalstorageService.storeCustomLayouts.mock.calls[0][0] as Array<LoadLayout>;
			expect(written.map(layout => layout.id)).toEqual(['a', 'b']);
			expect(service.layouts.items).toHaveLength(1);
		});
	});

	describe('getPreview', () => {
		it('should generate the preview once and cache it on the layout', () => {
			// Arrange
			const layout: Layout = { id: 'test-id', name: 'Test Layout', category: 'Test Category', mapping: [[0, 0, 0]] };
			const safeUrl = 'data:image/svg+xml;base64,...' as SafeUrlSVG;
			mockLayoutSvg.generateBase64SVG.mockClear();
			mockLayoutSvg.generateBase64SVG.mockReturnValue('data:image/svg+xml;base64,...');
			mockDomSanitizer.bypassSecurityTrustUrl.mockReturnValue(safeUrl);

			// Act & Assert
			expect(service.getPreview(layout)).toBe(safeUrl);
			expect(layout.previewSVG).toBe(safeUrl);
			expect(service.getPreview(layout)).toBe(safeUrl);
			expect(mockLayoutSvg.generateBase64SVG).toHaveBeenCalledTimes(1);
		});
	});

	describe('generatePreview', () => {
		it('should generate a preview SVG', () => {
			// Arrange
			const mapping: Mapping = [[0, 0, 0]];
			const safeUrl = 'data:image/svg+xml;base64,...' as SafeUrlSVG;

			mockLayoutSvg.generateBase64SVG.mockReturnValue('data:image/svg+xml;base64,...');
			mockDomSanitizer.bypassSecurityTrustUrl.mockReturnValue(safeUrl);

			// Act
			const result = service.generatePreview(mapping);

			// Assert
			expect(result).toBe(safeUrl);
			expect(mockLayoutSvg.generateBase64SVG).toHaveBeenCalledWith(mapping);
			expect(mockDomSanitizer.bypassSecurityTrustUrl).toHaveBeenCalledWith('data:image/svg+xml;base64,...');
		});
	});
});
