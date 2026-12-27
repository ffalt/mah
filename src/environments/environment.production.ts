import { env } from './env';

export const environment = {
	production: true,
	version: env.APP_VERSION,
	name: env.APP_NAME,
	mobile: env.APP_FEATURE_MOBILE,
	editor: env.APP_FEATURE_EDITOR,
	kyodai: env.APP_FEATURE_KYODAI,
	daily: env.APP_FEATURE_DAILY,
	logging: true,
	modules: [],
	openExternal: undefined,
	onWindowBlur: undefined,
	saveFile: undefined as ((filename: string, content: string) => Promise<boolean>) | undefined,
	readText: undefined as (() => Promise<string>) | undefined,
	writeText: undefined as ((text: string) => Promise<void>) | undefined
};
