// the Tauri dialog plugin replaces window.confirm with an async version on desktop, so its result must always be awaited
export async function confirmAction(message: string): Promise<boolean> {
	return Promise.resolve(window.confirm(message));
}
