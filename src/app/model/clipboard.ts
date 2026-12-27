import { environment } from '../../environments/environment';
import { log } from './log';

export async function copyText(text: string): Promise<boolean> {
	try {
		await (environment.writeText ? environment.writeText(text) : navigator.clipboard.writeText(text));
		return true;
	} catch (error) {
		log.warn('writing to the clipboard failed:', error);
		return false;
	}
}

// Safari and Firefox put their own paste popup in front of this, dismissing it counts as a refusal
export async function pasteText(): Promise<string | undefined> {
	try {
		return await (environment.readText ? environment.readText() : navigator.clipboard.readText());
	} catch (error) {
		log.warn('reading from the clipboard failed:', error);
		return undefined;
	}
}
