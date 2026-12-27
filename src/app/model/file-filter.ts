export function fileFilter(extension: string): string | undefined {
	const { userAgent, maxTouchPoints } = window.navigator;
	const isDesktopLikeIPad = userAgent.includes('Macintosh') && maxTouchPoints > 1;
	return isDesktopLikeIPad || /android|iphone|ipad|ipod/i.test(userAgent) ? undefined : extension;
}
