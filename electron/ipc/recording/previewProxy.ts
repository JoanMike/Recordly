import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { app } from "electron";
import { RECORDINGS_SETTINGS_FILE } from "../constants";
import { getFfmpegBinaryPath, getFfprobeBinaryPath } from "../ffmpeg/binary";
import { rememberApprovedLocalReadPath, resolveApprovedLocalMediaPath } from "../project/manager";
import { parseJsonWithByteOrderMark } from "../utils";

const run = promisify(execFile);
const PROXY_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const PROXY_MAX_WIDTH = 1920;
const PROXY_MAX_HEIGHT = 1080;
const PROXY_VIDEO_PATTERN = /\.(mp4|mov|webm|mkv|m4v)$/i;
const pendingProxies = new Map<string, Promise<PreviewProxyResult>>();

export interface PreviewProxyResult {
	success: boolean;
	proxyPath: string | null;
	reason?: string;
	error?: string;
}

function getProxyCacheDir(): string {
	return path.join(app.getPath("userData"), "preview-proxies");
}

async function isPreviewProxyEnabled(): Promise<boolean> {
	try {
		const content = await fs.readFile(RECORDINGS_SETTINGS_FILE, "utf-8");
		const parsed = parseJsonWithByteOrderMark<{ previewProxyEnabled?: unknown }>(content);
		return parsed.previewProxyEnabled !== false;
	} catch {
		return true;
	}
}

async function probeVideoDimensions(
	filePath: string,
): Promise<{ width: number; height: number } | null> {
	try {
		const { stdout } = await run(
			await getFfprobeBinaryPath(),
			[
				"-v",
				"error",
				"-select_streams",
				"v:0",
				"-show_entries",
				"stream=width,height",
				"-of",
				"json",
				filePath,
			],
			{ timeout: 10_000, maxBuffer: 512 * 1024, windowsHide: true },
		);
		const parsed = JSON.parse(stdout) as {
			streams?: Array<{ width?: number; height?: number }>;
		};
		const stream = parsed.streams?.[0];
		if (
			typeof stream?.width === "number" &&
			typeof stream?.height === "number" &&
			stream.width > 0 &&
			stream.height > 0
		) {
			return { width: stream.width, height: stream.height };
		}
		return null;
	} catch {
		return null;
	}
}

/**
 * Removes cached preview proxies that have not been touched in 30 days.
 */
export async function prunePreviewProxyCache(now = Date.now()): Promise<number> {
	const dir = getProxyCacheDir();
	let entries;
	try {
		entries = await fs.readdir(dir, { withFileTypes: true });
	} catch {
		return 0;
	}
	let removed = 0;
	for (const entry of entries) {
		if (!entry.isFile()) continue;
		const file = path.join(dir, entry.name);
		try {
			const stat = await fs.stat(file);
			if (now - stat.mtimeMs < PROXY_MAX_AGE_MS) continue;
			await fs.rm(file, { force: true });
			removed += 1;
		} catch {
			// Ignore files that vanished or are locked.
		}
	}
	return removed;
}

/**
 * Generates (or reuses) a lightweight 1080p H.264 preview proxy for videos
 * larger than 1080p (e.g. 4K / 1440p) so timeline scrubbing stays smooth.
 * Exports always continue reading the original full-resolution source file.
 */
export async function getOrCreatePreviewProxy(candidate: string): Promise<PreviewProxyResult> {
	if (!(await isPreviewProxyEnabled())) {
		return { success: true, proxyPath: null, reason: "disabled" };
	}

	const file = await resolveApprovedLocalMediaPath(candidate);
	if (!file || !PROXY_VIDEO_PATTERN.test(file)) {
		return { success: true, proxyPath: null, reason: "unsupported" };
	}

	let stat;
	try {
		stat = await fs.stat(file);
		if (!stat.isFile()) {
			return { success: true, proxyPath: null, reason: "not-a-file" };
		}
	} catch {
		return { success: true, proxyPath: null, reason: "missing" };
	}

	const key = createHash("sha256").update(`${file}:${stat.mtimeMs}:${stat.size}`).digest("hex");
	const existingPending = pendingProxies.get(key);
	if (existingPending) {
		return existingPending;
	}

	const task = (async (): Promise<PreviewProxyResult> => {
		const cacheDir = getProxyCacheDir();
		const targetPath = path.join(cacheDir, `${key}.mp4`);

		try {
			const cachedStat = await fs.stat(targetPath);
			if (cachedStat.isFile() && cachedStat.size > 0) {
				await fs.utimes(targetPath, new Date(), new Date()).catch(() => undefined);
				rememberApprovedLocalReadPath(targetPath);
				return { success: true, proxyPath: targetPath, reason: "cached" };
			}
		} catch {
			// Cache miss; continue to probe and generate.
		}

		const dims = await probeVideoDimensions(file);
		if (!dims || (dims.width <= PROXY_MAX_WIDTH && dims.height <= PROXY_MAX_HEIGHT)) {
			return { success: true, proxyPath: null, reason: "not-needed" };
		}

		await fs.mkdir(cacheDir, { recursive: true });
		const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp.mp4`;
		try {
			await run(
				await getFfmpegBinaryPath(),
				[
					"-hide_banner",
					"-loglevel",
					"error",
					"-nostdin",
					"-y",
					"-i",
					file,
					"-map",
					"0:v:0",
					"-map",
					"0:a?",
					"-vf",
					`scale='min(${PROXY_MAX_WIDTH},iw)':'min(${PROXY_MAX_HEIGHT},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2`,
					"-c:v",
					"libx264",
					"-preset",
					"ultrafast",
					"-crf",
					"24",
					"-pix_fmt",
					"yuv420p",
					"-g",
					"30",
					"-movflags",
					"+faststart",
					"-c:a",
					"copy",
					tempPath,
				],
				{ timeout: 10 * 60 * 1000, maxBuffer: 2 * 1024 * 1024, windowsHide: true },
			);
			await fs.rename(tempPath, targetPath);
			rememberApprovedLocalReadPath(targetPath);
			return { success: true, proxyPath: targetPath, reason: "generated" };
		} catch (error) {
			await fs.rm(tempPath, { force: true }).catch(() => undefined);
			return {
				success: false,
				proxyPath: null,
				error: error instanceof Error ? error.message : String(error),
			};
		}
	})();

	pendingProxies.set(key, task);
	try {
		return await task;
	} finally {
		pendingProxies.delete(key);
	}
}
