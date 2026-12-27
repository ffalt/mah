import { describe, expect, it } from 'vitest';
import type { BackupEntries } from './backup';
import { hasMergeableResults, mergeBackup, replaceWithBackup } from './backup-merge';

const mergeJson = (key: string, current: unknown, backup: unknown): unknown =>
	JSON.parse(mergeBackup({ [key]: JSON.stringify(current) }, { [key]: JSON.stringify(backup) })[key]);

const MONTH = 'daily.2026-12';
const DAY = '2026-12-01';
const result = (patch: object = {}): object => ({ challenge: 1, won: true, attempts: 1, firstTry: true, score: 10, ...patch });
const month = (days: object): object => ({ v: 1, days });
const layout = (id: string | undefined, name: string, x = 0): object => ({ id, name, map: [[0, [[0, x]]]] });

describe('hasMergeableResults', () => {
	it.each<[string, BackupEntries, boolean]>([
		['nothing', {}, false],
		['only settings and layouts', { settings: '{"lang":"de"}', boards: '[]', last: 'x' }, false],
		['a cleared score', { 'score.a': '{}' }, false],
		['a month without results', { [MONTH]: JSON.stringify(month({})) }, false],
		['only daily totals', { 'daily.meta': '{"streak":0,"best":0,"played":0,"won":0}' }, false],
		['a score', { 'score.a': '{"loseCount":1}' }, true],
		['a daily result', { [MONTH]: JSON.stringify(month({ [DAY]: result() })) }, true]
	])('should judge %s', (_name, entries, expected) => {
		expect(hasMergeableResults(entries)).toBe(expected);
	});
});

describe('replaceWithBackup', () => {
	it('should replace everything but the layouts', () => {
		const boards = JSON.stringify([layout('a', 'A')]);

		expect(replaceWithBackup({ 'settings': '{"lang":"de"}', 'score.a': '{"winCount":1}', boards }, { settings: '{"lang":"fr"}' }))
			.toEqual({ settings: '{"lang":"fr"}', boards });
	});

	it('should add the layouts of the backup to the current ones', () => {
		const current = { boards: JSON.stringify([layout('a', 'A')]) };
		const backup = { boards: JSON.stringify([layout('a', 'Renamed'), layout('b', 'B')]) };

		expect(JSON.parse(replaceWithBackup(current, backup).boards)).toEqual([layout('a', 'A'), layout('b', 'B')]);
	});

	it('should take the layouts of the backup when there are none yet', () => {
		const backup = { boards: JSON.stringify([layout('b', 'B')]) };

		expect(replaceWithBackup({}, backup)).toEqual(backup);
	});
});

describe('mergeBackup', () => {
	it('should always take the settings from the backup', () => {
		const merged = mergeBackup({ settings: '{"lang":"de"}', last: 'a', mirrorx: '"true"' }, { settings: '{"lang":"fr"}', last: 'b' });

		expect(merged).toEqual({ settings: '{"lang":"fr"}', last: 'b' });
	});

	it('should keep results that exist on one side only', () => {
		const merged = mergeBackup({ 'score.a': '{"winCount":1}' }, { 'score.b': '{"winCount":2}' });

		expect(merged).toEqual({ 'score.a': '{"winCount":1}', 'score.b': '{"winCount":2}' });
	});

	it('should add up the games of a board and keep the best time', () => {
		const current = { winCount: 2, playTime: 200, loseCount: 5, bestTime: 90 };
		const backup = { winCount: 3, playTime: 240, loseCount: 1, bestTime: 70 };
		const expected = { winCount: 5, playTime: 440, loseCount: 6, bestTime: 70 };

		expect(mergeJson('score.a', current, backup)).toEqual(expected);
		expect(mergeJson('score.a', backup, current)).toEqual(expected);
	});

	it('should take the best time from the side that has one', () => {
		expect(mergeJson('score.a', { loseCount: 1, bestTime: null }, { winCount: 1, playTime: 50, bestTime: 50 }))
			.toEqual({ winCount: 1, playTime: 50, loseCount: 1, bestTime: 50 });
	});

	it('should not duplicate days or layouts when the same data is merged', () => {
		const entries: BackupEntries = {
			[MONTH]: JSON.stringify(month({ [DAY]: result() })),
			'boards': JSON.stringify([layout('a', 'A')])
		};

		expect(mergeBackup(entries, entries)).toEqual(entries);
	});

	it('should join the days of a month', () => {
		expect(mergeJson(MONTH, month({ [DAY]: result() }), month({ '2026-12-02': result() })))
			.toEqual(month({ [DAY]: result(), '2026-12-02': result() }));
	});

	it.each([
		['the higher score', result({ score: 20 }), result({ score: 10 })],
		['the later state of the same day', result({ attempts: 3 }), result({ attempts: 1 })]
	])('should keep %s when a day is on both sides', (_name, better, worse) => {
		expect(mergeJson(MONTH, month({ [DAY]: better }), month({ [DAY]: worse }))).toEqual(month({ [DAY]: better }));
		expect(mergeJson(MONTH, month({ [DAY]: worse }), month({ [DAY]: better }))).toEqual(month({ [DAY]: better }));
	});

	it('should combine a win and a loss of the same day like two runs on one device', () => {
		const win = result({ score: 300, playTime: 50, attempts: 2, firstTry: false });
		const loss = result({ won: false, score: 900, firstTry: false });
		const expected = month({ [DAY]: result({ score: 900, playTime: 50, attempts: 2, firstTry: false }) });

		expect(mergeJson(MONTH, month({ [DAY]: win }), month({ [DAY]: loss }))).toEqual(expected);
		expect(mergeJson(MONTH, month({ [DAY]: loss }), month({ [DAY]: win }))).toEqual(expected);
	});

	it('should keep the best score and the shortest time when a day was won on both sides', () => {
		const slow = result({ score: 900, playTime: 80 });
		const fast = result({ score: 300, playTime: 50, attempts: 2, firstTry: false });
		const expected = month({ [DAY]: result({ score: 900, playTime: 50, attempts: 2 }) });

		expect(mergeJson(MONTH, month({ [DAY]: slow }), month({ [DAY]: fast }))).toEqual(expected);
		expect(mergeJson(MONTH, month({ [DAY]: fast }), month({ [DAY]: slow }))).toEqual(expected);
	});

	it('should keep the longest streak and have the totals counted again', () => {
		const meta = { v: 1, streak: 1, best: 2, played: 3, won: 2, rollup: { v: 1, through: '2026-11', played: 1, won: 1, bests: [] } };

		const merged = mergeJson('daily.meta', meta, { ...meta, best: 7 }) as Record<string, unknown>;

		expect(merged.best).toBe(7);
		expect(merged).not.toHaveProperty('rollup');
	});

	it('should drop the outdated rollup when only one side has totals', () => {
		const meta = '{"streak":1,"best":2,"played":3,"won":2,"rollup":{"through":"2026-11"}}';

		expect(mergeBackup({}, { 'daily.meta': meta })['daily.meta']).not.toContain('rollup');
		expect(mergeBackup({ 'daily.meta': meta }, {})['daily.meta']).not.toContain('rollup');
	});

	it('should add only layouts that are not known, with or without a stored id', () => {
		const current = [layout('a', 'A'), layout(undefined, 'No id', 2)];
		const backup = [layout('a', 'Renamed'), layout(undefined, 'Same places', 2), layout('b', 'B')];

		expect(mergeJson('boards', current, backup)).toEqual([{ id: 'a', name: 'A', map: [[0, [[0, 0]]]] }, { name: 'No id', map: [[0, [[0, 2]]]] }, layout('b', 'B')]);
	});
});
