import LZString from 'lz-string';
import { describe, expect, it } from 'vitest';
import { type BackupEntries, NewerBackupError, createBackup, isBackupKey, isBackupText, parseBackup } from './backup';
import { hashString } from './hash';

const ENTRIES: BackupEntries = {
	'settings': JSON.stringify({ lang: 'de', sounds: false, theme: 'green', pattern: null }),
	'score.classic': JSON.stringify({ winCount: 2, bestTime: 61_000, playTime: null }),
	'boards': JSON.stringify([{ id: 'x', name: 'Größe 麻雀 🀄', map: [[0, [[0, 0]]]] }]),
	'daily.2026-12': JSON.stringify({ v: 1, days: { '2026-12-01': { challenge: 1, won: true, attempts: 1, firstTry: true } } }),
	'daily.meta': JSON.stringify({ v: 1, streak: 1, best: 2, played: 3, won: 2, rollup: { v: 1, through: '2026-11', played: 1, won: 1, bests: [{ challenge: 1, score: 5, dayKey: '2026-11-01', won: true }] } }),
	'last': 'classic',
	'mirrorx': '"random"',
	'mirrory': '"true"'
};

// must stay readable forever, a dependency upgrade that breaks this breaks the backups people already have
const BACKUP_MADE_WITH_LZ_STRING_1_5_0 = 'MAH-BACKUP:284799027:N4IgbiBcCMA0IEMAOSogEwDpqYMwngFMA7AFwCcBLQgZylBsNNMuIHM7IRgAdEAGwTs+kPgBNCfWHxoB7AK7ExNEQDME/RgF8CIGgGNZ5QpgA/AI0Lk0vEAHdWAYQVkR6aSEs1SAFUoBbSSgANmgABgideEFvNAsrEC0tIA=';

const BYTE_ORDER_MARK = '\u{FEFF}';

const wrap = (content: unknown): string => {
	const json = JSON.stringify(content);
	return `MAH-BACKUP:${hashString(json)}:${LZString.compressToBase64(json)}`;
};

const withEntry = (key: string, value: unknown): string => wrap({ v: 1, app: 'TEST', entries: { [key]: value } });

describe('backup', () => {
	it('should restore exactly what was saved', () => {
		expect(parseBackup(createBackup(ENTRIES, 'TEST'))).toEqual(ENTRIES);
	});

	it('should restore an empty backup', () => {
		expect(parseBackup(createBackup({}, 'TEST'))).toEqual({});
	});

	it('should still read a backup made with lz-string 1.5.0', () => {
		expect(parseBackup(BACKUP_MADE_WITH_LZ_STRING_1_5_0)).toEqual({
			'settings': '{"lang":"de","sounds":false}',
			'score.über': '{"winCount":2,"bestTime":61000}',
			'last': 'über'
		});
	});

	it('should ignore whitespace added while the text was passed around', () => {
		const text = createBackup(ENTRIES, 'TEST');
		const wrapped = `${BYTE_ORDER_MARK} \n${text.replace(/(.{40})/g, '$1\r\n ')}\n`;

		expect(isBackupText(wrapped)).toBe(true);
		expect(parseBackup(wrapped)).toEqual(ENTRIES);
	});

	it('should leave out corrupted entries so the rest stays restorable', () => {
		const text = createBackup({ ...ENTRIES, 'score.broken': '{"winCount":' }, 'TEST');

		expect(parseBackup(text)).toEqual(ENTRIES);
	});

	it('should leave out only the unreadable layouts', () => {
		const good = { id: 'a', name: 'A', map: [[0, [[0, 0]]]] };
		const text = createBackup({ boards: JSON.stringify([good, { id: 'b', name: 'B', map: 'broken' }]) }, 'TEST');

		expect(parseBackup(text)).toEqual({ boards: JSON.stringify([good]) });
	});

	it('should keep settings of any plain type', () => {
		const entries = { settings: JSON.stringify({ lang: 'de', sounds: false, volume: 5, pattern: null }) };

		expect(parseBackup(createBackup(entries, 'TEST'))).toEqual(entries);
	});

	it('should reject cut off text at any length', () => {
		const text = createBackup(ENTRIES, 'TEST');
		for (let length = 0; length < text.length - 4; length += 7) {
			expect(() => parseBackup(text.slice(0, length))).toThrow('Backup failed');
		}
	});

	it('should reject a changed character', () => {
		const text = createBackup(ENTRIES, 'TEST');
		const index = Math.floor(text.length / 2);
		const changed = text.slice(0, index) + (text[index] === 'A' ? 'B' : 'A') + text.slice(index + 1);

		expect(() => parseBackup(changed)).toThrow('Backup failed');
	});

	it.each([
		['an older version', wrap({ v: 0, app: 'TEST', entries: {} })],
		['missing entries', wrap({ v: 1, app: 'TEST' })],
		['plain json', JSON.stringify({ v: 1, app: 'TEST', entries: {} })],
		['the running game', withEntry('state', '{}')],
		['a value that is not text', withEntry('settings', { lang: 'de' })],
		['broken json', withEntry('settings', '{')],
		['settings of the wrong type', withEntry('settings', '{"lang":{"a":1}}')],
		['a score of the wrong type', withEntry('score.x', '{"winCount":"2"}')],
		['layouts that are no list', withEntry('boards', '{}')],
		['a layout without a readable map', withEntry('boards', '[{"name":"x","map":"y"}]')],
		['a daily month without days', withEntry('daily.2026-12', '{"v":1}')],
		['a daily result of the wrong type', withEntry('daily.2026-12', '{"v":1,"days":{"2026-12-01":{"won":1}}}')],
		['a broken daily rollup', withEntry('daily.meta', '{"streak":1,"best":1,"played":1,"won":1,"rollup":{"bests":1}}')]
	])('should reject %s', (_name, text) => {
		expect(() => parseBackup(text)).toThrow('Backup failed');
	});

	it.each([
		['a higher version', wrap({ v: 2, app: 'TEST', entries: {} })],
		['a higher version with another structure', wrap({ v: 2, app: 'TEST' })],
		['an unknown key', withEntry('other', '{}')]
	])('should recognise a newer backup by %s', (_name, text) => {
		expect(() => parseBackup(text)).toThrow(NewerBackupError);
	});

	it('should not call a broken entry a newer backup', () => {
		expect(() => parseBackup(withEntry('settings', '{'))).not.toThrow(NewerBackupError);
	});

	it('should not treat the running game as part of a backup', () => {
		expect(isBackupKey('state')).toBe(false);
		expect(Object.keys(ENTRIES).every(key => isBackupKey(key))).toBe(true);
	});
});
