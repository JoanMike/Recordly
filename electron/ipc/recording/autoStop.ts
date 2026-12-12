import fs from "node:fs/promises";
import { Notification } from "electron";
import { RECORDINGS_SETTINGS_FILE } from "../constants";
import { parseJsonWithByteOrderMark } from "../utils";

export interface AutoStopSettings {
	/** 0 disables the limit. */
	autoStopMinutes: number;
	/** Warn when the recordings drive has less than this many GB free. 0 disables the warning. */
	lowDiskWarnGb: number;
}

const DEFAULT_SETTINGS: AutoStopSettings = { autoStopMinutes: 0, lowDiskWarnGb: 2 };
const CHECK_INTERVAL_MS = 15_000;

export async function readAutoStopSettings(): Promise<AutoStopSettings> {
	try {
		const content = await fs.readFile(RECORDINGS_SETTINGS_FILE, "utf-8");
		const parsed = parseJsonWithByteOrderMark<Partial<AutoStopSettings>>(content);
		return {
			autoStopMinutes:
				typeof parsed.autoStopMinutes === "number" &&
				Number.isFinite(parsed.autoStopMinutes) &&
				parsed.autoStopMinutes > 0
					? Math.round(parsed.autoStopMinutes)
					: 0,
			lowDiskWarnGb:
				typeof parsed.lowDiskWarnGb === "number" &&
				Number.isFinite(parsed.lowDiskWarnGb) &&
				parsed.lowDiskWarnGb >= 0
					? parsed.lowDiskWarnGb
					: DEFAULT_SETTINGS.lowDiskWarnGb,
		};
	} catch {
		return { ...DEFAULT_SETTINGS };
	}
}

export async function getFreeDiskGb(targetDir: string): Promise<number | null> {
	try {
		const stats = await fs.statfs(targetDir);
		return (stats.bavail * stats.bsize) / 1024 ** 3;
	} catch {
		return null;
	}
}

let watchTimer: NodeJS.Timeout | null = null;
let watchGeneration = 0;
let warnedThisRecording = false;
let activeStartedAt = 0;
let accumulatedActiveMs = 0;
let watchPaused = false;

function getRecordedElapsedMs(now = Date.now()): number {
	if (watchPaused || activeStartedAt <= 0) {
		return accumulatedActiveMs;
	}
	return accumulatedActiveMs + Math.max(0, now - activeStartedAt);
}

function notify(title: string, body: string) {
	try {
		new Notification({ title, body }).show();
	} catch {
		// Notifications are best-effort (focus assist, missing shell support).
	}
}

export function pauseAutoStopWatch(): void {
	if (!watchTimer || watchPaused) return;
	accumulatedActiveMs = getRecordedElapsedMs();
	activeStartedAt = 0;
	watchPaused = true;
}

export function resumeAutoStopWatch(): void {
	if (!watchTimer || !watchPaused) return;
	activeStartedAt = Date.now();
	watchPaused = false;
}

export async function stopAutoStopWatch(): Promise<void> {
	watchGeneration += 1;
	watchPaused = false;
	activeStartedAt = 0;
	accumulatedActiveMs = 0;
	if (!watchTimer) return;
	clearInterval(watchTimer);
	watchTimer = null;
}

/**
 * Watches a running capture: stops it when the configured limit is reached and
 * warns when the recordings drive is running out of space.
 */
export async function startAutoStopWatch(options: {
	recordingsDir: string;
	onAutoStop: () => void;
}): Promise<void> {
	await stopAutoStopWatch();
	const generation = watchGeneration;
	const settings = await readAutoStopSettings();
	if (generation !== watchGeneration) return;
	if (settings.autoStopMinutes === 0 && settings.lowDiskWarnGb <= 0) return;

	activeStartedAt = Date.now();
	accumulatedActiveMs = 0;
	watchPaused = false;
	warnedThisRecording = false;

	const checkDisk = async () => {
		if (warnedThisRecording || settings.lowDiskWarnGb <= 0 || generation !== watchGeneration) {
			return;
		}
		const freeGb = await getFreeDiskGb(options.recordingsDir);
		if (
			generation !== watchGeneration ||
			warnedThisRecording ||
			freeGb === null ||
			freeGb >= settings.lowDiskWarnGb
		) {
			return;
		}
		warnedThisRecording = true;
		notify(
			"Low disk space",
			`Only ${freeGb.toFixed(1)} GB left where recordings are saved. Stop the recording or free up space.`,
		);
	};

	await checkDisk();
	if (generation !== watchGeneration) return;

	watchTimer = setInterval(() => {
		if (generation !== watchGeneration) return;
		void checkDisk();
		if (
			!watchPaused &&
			settings.autoStopMinutes > 0 &&
			getRecordedElapsedMs() >= settings.autoStopMinutes * 60_000
		) {
			void stopAutoStopWatch();
			notify(
				"Recording stopped",
				`The ${settings.autoStopMinutes} minute recording limit was reached.`,
			);
			options.onAutoStop();
		}
	}, CHECK_INTERVAL_MS);
	watchTimer.unref?.();
}
