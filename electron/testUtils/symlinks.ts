import fsSync from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

let cachedFileSymlinkSupport: boolean | null = null;

/**
 * Probes whether the current OS account can create file symlinks.
 * On Windows without Developer Mode or elevation, file symlinks fail with EPERM,
 * while directory junctions remain allowed.
 */
export function canCreateFileSymlink(): boolean {
	if (cachedFileSymlinkSupport !== null) return cachedFileSymlinkSupport;
	if (process.platform !== "win32") {
		cachedFileSymlinkSupport = true;
		return true;
	}
	const dir = fsSync.mkdtempSync(path.join(os.tmpdir(), "recordly-symlink-probe-"));
	try {
		const target = path.join(dir, "target.txt");
		const link = path.join(dir, "link.txt");
		fsSync.writeFileSync(target, "probe");
		fsSync.symlinkSync(target, link);
		cachedFileSymlinkSupport = true;
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code === "EPERM" || code === "EACCES") {
			cachedFileSymlinkSupport = false;
		} else {
			throw error;
		}
	} finally {
		fsSync.rmSync(dir, { recursive: true, force: true });
	}
	return cachedFileSymlinkSupport;
}

/** Creates a directory symlink, using a Windows junction when unprivileged. */
export function createDirSymlink(target: string, linkPath: string): Promise<void> {
	return fs.symlink(target, linkPath, process.platform === "win32" ? "junction" : "dir");
}

/** Creates a file symlink if permitted, returning false on Windows EPERM/EACCES. */
export async function tryCreateFileSymlink(target: string, linkPath: string): Promise<boolean> {
	try {
		await fs.symlink(target, linkPath);
		return true;
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (process.platform === "win32" && (code === "EPERM" || code === "EACCES")) {
			return false;
		}
		throw error;
	}
}
