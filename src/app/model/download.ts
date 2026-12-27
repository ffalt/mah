import { environment } from '../../environments/environment';

export function downloadFile(filename: string, content: string, type: string): void {
	const blob = new Blob([content], { type });
	const url = window.URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	a.style.display = 'none';
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => {
		window.URL.revokeObjectURL(url);
	}, 0);
}

export async function saveTextFile(filename: string, content: string, type = 'application/octet-stream'): Promise<boolean> {
	if (environment.saveFile) {
		return environment.saveFile(filename, content);
	}
	downloadFile(filename, content, type);
	return true;
}
