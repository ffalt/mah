import { env } from './env';
import { readText, writeText } from '@tauri-apps/plugin-clipboard-manager';
import { save } from '@tauri-apps/plugin-dialog';
import { writeTextFile } from '@tauri-apps/plugin-fs';
import { openUrl } from '@tauri-apps/plugin-opener';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

export const environment = {
	production: true,
	version: env.APP_VERSION,
	name: env.APP_NAME,
	mobile: true,
	editor: env.APP_FEATURE_EDITOR,
	kyodai: env.APP_FEATURE_KYODAI,
	daily: env.APP_FEATURE_DAILY,
	modules: [],
	logging: false,
	openExternal: openExternal,
	onWindowBlur: onWindowBlur,
	saveFile: saveFile,
	readText: readText,
	writeText: async (text: string): Promise<void> => writeText(text)
};

export async function saveFile(filename: string, content: string): Promise<boolean> {
	const path = await save({ defaultPath: filename });
	if (!path) {
		return false;
	}
	await writeTextFile(path, content);
	return true;
}

export function openExternal(url: string): void {
	openUrl(url)
		.catch(error => {
			if (environment.logging) {
				// eslint-disable-next-line no-console
				console.error('openUrl failed', error);
			}
		});
}

let _tauriUnlistenBlur: UnlistenFn | undefined;

export function onWindowBlur(callback: () => void): void {
	listen('tauri://blur', () => {
		callback();
	}).then(un => {
		// eslint-disable-next-line unicorn/no-top-level-assignment-in-function
		_tauriUnlistenBlur = un;
	}).catch(error => {
		if (environment.logging) {
			// eslint-disable-next-line no-console
			console.error('onWindowBlur failed', error);
		}
	});
}
