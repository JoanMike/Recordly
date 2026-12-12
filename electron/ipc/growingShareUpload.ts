// Local-only fork: progressive cloud share uploads are disabled.

export function progressiveShareFfmpegArgs(args: string[]): string[] {
	return args;
}

export function replaceShareExportSource(_previousPath: string, _nextPath: string) {
	// No-op in local-only mode.
}

export function observeShareExportSource(_ownerId: number, _filePath: string) {
	// No-op in local-only mode.
}
