type ErrorReportButtonProps = {
	error: string;
	context?: string;
	format?: "mp4" | "gif" | "unknown";
	compact?: boolean;
	prepareReport?: unknown;
};

/** Local-only fork: never submits diagnostic reports to external servers. */
export function ErrorReportButton(_props: ErrorReportButtonProps) {
	return null;
}
