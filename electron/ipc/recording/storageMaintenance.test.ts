import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let testDir = "";
const trashItemMock = vi.fn(async (target: string) => {
	await fs.rm(target, { force: true });
});

vi.mock("electron", () => ({
	shell: {
		trashItem: (...args: [string]) => trashItemMock(...args),
	},
}));

vi.mock("../utils", () => ({
	getRecordingsDir: async () => testDir,
}));

import {
	getRecordingsStorageUsage,
	purgeRecordingsOlderThan,
} from "./storageMaintenance";

describe("storageMaintenance", () => {
	beforeEach(async () => {
		testDir = await fs.mkdtemp(path.join(os.tmpdir(), "recordly-storage-"));
		trashItemMock.mockClear();
	});

	afterEach(async () => {
		await fs.rm(testDir, { recursive: true, force: true });
	});

	it("moves old recording bundles including webcam and sidecars to trash without double-counting", async () => {
		const oldTime = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
		const files = [
			"recording-100.mp4",
			"recording-100-webcam.mp4",
			"recording-100.system.wav",
			"recording-100.cursor.json",
		];
		for (const name of files) {
			const full = path.join(testDir, name);
			await fs.writeFile(full, Buffer.alloc(1024));
			await fs.utimes(full, oldTime, oldTime);
		}
		// Recent file should be preserved.
		await fs.writeFile(path.join(testDir, "recording-200.mp4"), Buffer.alloc(2048));

		const usageBefore = await getRecordingsStorageUsage();
		expect(usageBefore.recordings).toBe(2);
		expect(usageBefore.bytes).toBe(4 * 1024 + 2048);

		const purged = await purgeRecordingsOlderThan(30);
		expect(purged.removed).toBe(1);
		expect(purged.freedBytes).toBe(4 * 1024);
		expect(trashItemMock).toHaveBeenCalledTimes(4);

		const usageAfter = await getRecordingsStorageUsage();
		expect(usageAfter.recordings).toBe(1);
		expect(usageAfter.bytes).toBe(2048);
	});
});
