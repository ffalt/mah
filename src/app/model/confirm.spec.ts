import { afterEach, describe, expect, it, vi } from 'vitest';
import { confirmAction } from './confirm';

describe('confirmAction', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('should resolve to the answer of the browser dialog', async () => {
		vi.spyOn(window, 'confirm').mockReturnValue(false);

		expect(await confirmAction('sure?')).toBe(false);
	});

	it('should wait for the answer of an async native dialog', async () => {
		vi.spyOn(window, 'confirm').mockReturnValue(Promise.resolve(false) as unknown as boolean);

		expect(await confirmAction('sure?')).toBe(false);
	});
});
