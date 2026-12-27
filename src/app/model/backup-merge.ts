import type { BackupEntries } from './backup';
import { expandMapping, mappingToID } from './mapping';
import type { DailyMetaStore, DailyMonthStore, DailyResultStore, LayoutScoreStore, LoadLayout } from './types';

const SCORE_KEY = /^score\./;
const DAILY_MONTH_KEY = /^daily\.\d/;
const DAILY_META_KEY = 'daily.meta';
const LAYOUTS_KEY = 'boards';

function hasResults(key: string, value: string): boolean {
	if (SCORE_KEY.test(key)) {
		return Object.values(JSON.parse(value) as LayoutScoreStore).some(Boolean);
	}
	return DAILY_MONTH_KEY.test(key) && Object.keys((JSON.parse(value) as DailyMonthStore).days).length > 0;
}

export function hasMergeableResults(entries: BackupEntries): boolean {
	return Object.entries(entries).some(([key, value]) => hasResults(key, value));
}

function sum(a = 0, b = 0): number | undefined {
	return a + b || undefined;
}

function shortestTime(a?: number, b?: number): number | undefined {
	return a && b ? Math.min(a, b) : (a || b || undefined);
}

// only totals are stored, so both sides are expected to come from different games
function mergeScore(current: LayoutScoreStore, backup: LayoutScoreStore): LayoutScoreStore {
	return {
		winCount: sum(current.winCount, backup.winCount),
		loseCount: sum(current.loseCount, backup.loseCount),
		playTime: sum(current.playTime, backup.playTime),
		bestTime: shortestTime(current.bestTime, backup.bestTime)
	};
}

// same rules as playing the day again on one device, see DailyService.record
function mergeResult(current: DailyResultStore, backup: DailyResultStore): DailyResultStore {
	return {
		...current,
		won: current.won || backup.won,
		playTime: shortestTime(current.playTime, backup.playTime),
		score: Math.max(current.score ?? 0, backup.score ?? 0),
		attempts: Math.max(current.attempts, backup.attempts),
		firstTry: current.firstTry || backup.firstTry
	};
}

function mergeMonth(current: DailyMonthStore, backup: DailyMonthStore): DailyMonthStore {
	const days = { ...current.days };
	for (const [dayKey, result] of Object.entries(backup.days)) {
		days[dayKey] = days[dayKey] ? mergeResult(days[dayKey], result) : result;
	}
	return { ...current, days };
}

// without the rollup the totals are counted again from the merged months
function mergeMeta(current: DailyMetaStore, backup: DailyMetaStore): DailyMetaStore {
	return { ...current, best: Math.max(current.best, backup.best), rollup: undefined };
}

function layoutId(layout: LoadLayout): string {
	return layout.id || mappingToID(expandMapping(layout.map));
}

function mergeLayouts(current: Array<LoadLayout>, backup: Array<LoadLayout>): Array<LoadLayout> {
	const known = new Set(current.map(layout => layoutId(layout)));
	return [...current, ...backup.filter(layout => !known.has(layoutId(layout)))];
}

function mergeValue(key: string, current: string, backup: string): string {
	const merge = <T>(merger: (a: T, b: T) => T): string => JSON.stringify(merger(JSON.parse(current) as T, JSON.parse(backup) as T));
	if (SCORE_KEY.test(key)) {
		return merge(mergeScore);
	}
	if (DAILY_MONTH_KEY.test(key)) {
		return merge(mergeMonth);
	}
	return key === DAILY_META_KEY ? merge(mergeMeta) : merge(mergeLayouts);
}

function withoutRollup(meta: string): string {
	return JSON.stringify({ ...(JSON.parse(meta) as DailyMetaStore), rollup: undefined });
}

export function replaceWithBackup(current: BackupEntries, backup: BackupEntries): BackupEntries {
	const layouts = current[LAYOUTS_KEY];
	if (layouts === undefined) {
		return backup;
	}
	return { ...backup, [LAYOUTS_KEY]: backup[LAYOUTS_KEY] === undefined ? layouts : mergeValue(LAYOUTS_KEY, layouts, backup[LAYOUTS_KEY]) };
}

// both sides must be valid entries; settings and everything else that is no result is taken from the backup
export function mergeBackup(current: BackupEntries, backup: BackupEntries): BackupEntries {
	const merged = { ...backup };
	for (const [key, value] of Object.entries(current)) {
		if (key === DAILY_META_KEY || key === LAYOUTS_KEY || SCORE_KEY.test(key) || DAILY_MONTH_KEY.test(key)) {
			merged[key] = backup[key] === undefined ? value : mergeValue(key, value, backup[key]);
		}
	}
	if (merged[DAILY_META_KEY] !== undefined) {
		merged[DAILY_META_KEY] = withoutRollup(merged[DAILY_META_KEY]);
	}
	return merged;
}
