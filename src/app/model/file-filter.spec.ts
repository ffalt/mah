import { afterEach, describe, expect, it, vi } from 'vitest';
import { fileFilter } from './file-filter';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';

describe('fileFilter', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it.each([
		['macOS', MAC, 0, '.mah'],
		['Windows with a touch screen', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10, '.mah'],
		['Linux', 'Mozilla/5.0 (X11; Linux x86_64)', 0, '.mah'],
		['Android', 'Mozilla/5.0 (Linux; Android 15; Pixel 9)', 5, undefined],
		['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5, undefined],
		['iPad', MAC, 5, undefined]
	])('should handle %s', (_name, userAgent, maxTouchPoints, expected) => {
		vi.stubGlobal('navigator', { userAgent, maxTouchPoints });

		expect(fileFilter('.mah')).toBe(expected);
	});
});
