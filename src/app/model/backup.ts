import LZString from 'lz-string';
import { hashString } from './hash';
import { isValidCompactMapping } from './mapping';

// storage keys without the app prefix, mapped to the raw stored strings
export type BackupEntries = Record<string, string>;

interface BackupContent {
	v: number;
	app: string;
	entries: BackupEntries;
}

const BACKUP_VERSION = 1;
const BACKUP_PREFIX = 'MAH-BACKUP:';
const BACKUP_FORMAT = /^MAH-BACKUP:(\d+):([\d+/=A-Za-z]+)$/;
export const MAX_IMPORT_TEXT_SIZE = 10 * 1024 * 1024;

export class NewerBackupError extends Error {
	override readonly name = 'NewerBackupError';
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasNumbers(value: Record<string, unknown>, keys: Array<string>): boolean {
	return keys.every(key => typeof value[key] === 'number');
}

function isSettings(value: unknown): boolean {
	return isRecord(value) && Object.values(value).every(entry => entry === null || typeof entry !== 'object');
}

function isScore(value: unknown): boolean {
	return isRecord(value) && Object.values(value).every(entry => entry === null || typeof entry === 'number');
}

function isLayout(value: unknown): boolean {
	return isRecord(value) && typeof value.name === 'string' && isValidCompactMapping(value.map);
}

function isLayoutList(value: unknown): boolean {
	return Array.isArray(value) && value.every(layout => isLayout(layout));
}

function isDailyResult(value: unknown): boolean {
	return isRecord(value) && hasNumbers(value, ['challenge', 'attempts']) && typeof value.won === 'boolean';
}

function isDailyMonth(value: unknown): boolean {
	return isRecord(value) && isRecord(value.days) && Object.values(value.days).every(result => isDailyResult(result));
}

function isDailyBest(value: unknown): boolean {
	return isRecord(value) && hasNumbers(value, ['challenge', 'score']) && typeof value.dayKey === 'string';
}

function isDailyRollup(value: unknown): boolean {
	if (!isRecord(value) || !hasNumbers(value, ['v', 'played', 'won']) || typeof value.through !== 'string') {
		return false;
	}
	return Array.isArray(value.bests) && value.bests.every(best => isDailyBest(best));
}

function isDailyMeta(value: unknown): boolean {
	if (!isRecord(value) || !hasNumbers(value, ['streak', 'best', 'played', 'won'])) {
		return false;
	}
	return value.rollup === undefined || isDailyRollup(value.rollup);
}

function isText(value: unknown): boolean {
	return typeof value === 'string';
}

const VALIDATORS: Array<{ key: RegExp; isValid: (value: unknown) => boolean }> = [
	{ key: /^settings$/, isValid: isSettings },
	{ key: /^score\../, isValid: isScore },
	{ key: /^boards$/, isValid: isLayoutList },
	{ key: /^daily\.\d{4}-\d{2}$/, isValid: isDailyMonth },
	{ key: /^daily\.meta$/, isValid: isDailyMeta },
	{ key: /^mirror[xy]$/, isValid: isText }
];

// the only entry that is stored as plain text instead of JSON
const LAST_PLAYED_KEY = 'last';

export function isBackupKey(key: string): boolean {
	return key === LAST_PLAYED_KEY || VALIDATORS.some(validator => validator.key.test(key));
}

function isValidEntry(key: string, value: unknown): value is string {
	if (typeof value !== 'string') {
		return false;
	}
	if (key === LAST_PLAYED_KEY) {
		return true;
	}
	try {
		const parsed: unknown = JSON.parse(value);
		return VALIDATORS.some(validator => validator.key.test(key) && validator.isValid(parsed));
	} catch {
		return false;
	}
}

export function isBackupText(text: string): boolean {
	return text.trimStart().startsWith(BACKUP_PREFIX);
}

function withReadableLayouts(entries: BackupEntries): BackupEntries {
	try {
		const layouts: unknown = JSON.parse(entries.boards);
		return Array.isArray(layouts) ? { ...entries, boards: JSON.stringify(layouts.filter(layout => isLayout(layout))) } : entries;
	} catch {
		return entries;
	}
}

export function readableEntries(entries: BackupEntries): BackupEntries {
	return Object.fromEntries(Object.entries(withReadableLayouts(entries)).filter(([key, value]) => isValidEntry(key, value)));
}

export function createBackup(entries: BackupEntries, app: string): string {
	const content: BackupContent = { v: BACKUP_VERSION, app, entries: readableEntries(entries) };
	const json = JSON.stringify(content);
	return `${BACKUP_PREFIX}${hashString(json)}:${LZString.compressToBase64(json)}`;
}

function isFromNewerVersion(content: Record<string, unknown>): boolean {
	if (typeof content.v === 'number' && content.v > BACKUP_VERSION) {
		return true;
	}
	return isRecord(content.entries) && Object.keys(content.entries).some(key => !isBackupKey(key));
}

export function parseBackup(text: string): BackupEntries {
	const [, checksum, data] = BACKUP_FORMAT.exec(text.replace(/\s+/g, '')) ?? [];
	if (!data) {
		throw new Error('Backup failed: Unknown format');
	}
	const json = LZString.decompressFromBase64(data);
	if (!json || String(hashString(json)) !== checksum) {
		throw new Error('Backup failed: Text is damaged or incomplete');
	}
	const content: unknown = JSON.parse(json);
	if (isRecord(content) && isFromNewerVersion(content)) {
		throw new NewerBackupError('Backup failed: Made by a newer version');
	}
	if (!isRecord(content) || content.v !== BACKUP_VERSION || !isRecord(content.entries)) {
		throw new Error('Backup failed: Unsupported version');
	}
	const invalid = Object.entries(content.entries).find(([key, value]) => !isValidEntry(key, value));
	if (invalid) {
		throw new Error(`Backup failed: Invalid entry "${invalid[0].slice(0, 50)}"`);
	}
	return content.entries as BackupEntries;
}
