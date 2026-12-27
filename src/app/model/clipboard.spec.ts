import { afterEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../environments/environment';
import { copyText, pasteText } from './clipboard';

const mockClipboard = (clipboard?: Partial<Clipboard>): void => {
	Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
};

describe('clipboard', () => {
	afterEach(() => {
		mockClipboard();
		environment.readText = undefined;
		environment.writeText = undefined;
	});

	it('should use the browser clipboard', async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		mockClipboard({ writeText, readText: async () => Promise.resolve('pasted') });

		expect(await copyText('text')).toBe(true);
		expect(writeText).toHaveBeenCalledWith('text');
		expect(await pasteText()).toBe('pasted');
	});

	it('should report failure when the browser has no clipboard access', async () => {
		mockClipboard();

		expect(await copyText('text')).toBe(false);
		expect(await pasteText()).toBeUndefined();
	});

	it('should report failure when access is refused', async () => {
		const refuse = async (): Promise<never> => Promise.reject(new Error('NotAllowedError'));
		mockClipboard({ writeText: refuse, readText: refuse });

		expect(await copyText('text')).toBe(false);
		expect(await pasteText()).toBeUndefined();
	});

	it('should prefer the native clipboard', async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		environment.writeText = writeText;
		environment.readText = async () => Promise.resolve('native');

		expect(await copyText('text')).toBe(true);
		expect(writeText).toHaveBeenCalledWith('text');
		expect(await pasteText()).toBe('native');
	});
});
