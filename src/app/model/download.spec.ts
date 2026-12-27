import { type Mock, type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../environments/environment';
import { downloadFile, saveTextFile } from './download';

describe('downloadFile', () => {
	let mockClick: Mock;
	let objectURLSpy: Mock;
	let revokeURLSpy: Mock;
	let elementSpy: MockInstance;
	let anchor: HTMLAnchorElement;

	beforeEach(() => {
		vi.useFakeTimers();
		mockClick = vi.fn();
		// a real element so the append/remove the download does are exercised
		anchor = document.createElement('a');
		anchor.click = mockClick;
		elementSpy = vi.spyOn(document, 'createElement').mockReturnValue(anchor);
		objectURLSpy = vi.fn().mockReturnValue('blob:url');
		revokeURLSpy = vi.fn();
		(window.URL as unknown as Record<string, unknown>).createObjectURL = objectURLSpy;
		(window.URL as unknown as Record<string, unknown>).revokeObjectURL = revokeURLSpy;
	});

	afterEach(() => {
		elementSpy.mockRestore();
		vi.useRealTimers();
	});

	it('should set href from createObjectURL', () => {
		downloadFile('file.mah', 'content', 'text/json');

		expect(anchor.href).toBe('blob:url');
	});

	it('should set the download attribute to the filename', () => {
		downloadFile('my-file.mah', 'content', 'text/json');

		expect(anchor.download).toBe('my-file.mah');
	});

	it('should call click on the anchor element', () => {
		downloadFile('file.mah', 'content', 'text/json');

		expect(mockClick).toHaveBeenCalled();
	});

	it('should call createObjectURL with a Blob', () => {
		downloadFile('file.mah', 'data', 'text/plain');

		expect(objectURLSpy).toHaveBeenCalledWith(expect.any(Blob));
	});

	it('should click the anchor while it is part of the document', () => {
		mockClick.mockImplementation(() => {
			expect(anchor.isConnected).toBe(true);
		});

		downloadFile('file.mah', 'content', 'text/json');

		expect(mockClick).toHaveBeenCalled();
		expect(anchor.isConnected).toBe(false);
	});

	it('should revoke the object url once the click is done', () => {
		downloadFile('file.mah', 'content', 'text/json');

		expect(revokeURLSpy).not.toHaveBeenCalled();

		vi.runAllTimers();

		expect(revokeURLSpy).toHaveBeenCalledWith('blob:url');
	});
});

describe('saveTextFile', () => {
	afterEach(() => {
		environment.saveFile = undefined;
		vi.restoreAllMocks();
	});

	it('should download the file in the browser', async () => {
		const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue(undefined);
		(window.URL as unknown as Record<string, unknown>).createObjectURL = vi.fn().mockReturnValue('blob:url');
		(window.URL as unknown as Record<string, unknown>).revokeObjectURL = vi.fn();

		expect(await saveTextFile('file.txt', 'content')).toBe(true);
		expect(click).toHaveBeenCalledTimes(1);
	});

	it.each([[undefined, 'application/octet-stream'], ['text/json', 'text/json']])('should download with type %s as %s', async (type, expected) => {
		vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue(undefined);
		const createObjectURL = vi.fn<(blob: Blob) => string>().mockReturnValue('blob:url');
		(window.URL as unknown as Record<string, unknown>).createObjectURL = createObjectURL;
		(window.URL as unknown as Record<string, unknown>).revokeObjectURL = vi.fn();

		await saveTextFile('file.txt', 'content', type);

		expect(createObjectURL.mock.calls[0][0].type).toBe(expected);
	});

	it('should use the native save dialog and report when it was cancelled', async () => {
		const saveFile = vi.fn().mockResolvedValue(false);
		environment.saveFile = saveFile;

		expect(await saveTextFile('file.txt', 'content')).toBe(false);
		expect(saveFile).toHaveBeenCalledWith('file.txt', 'content');
	});
});
