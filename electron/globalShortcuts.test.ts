import { describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({
	app: { getPath: () => "/tmp/recordly-test" },
	globalShortcut: {
		register: vi.fn(() => true),
		unregister: vi.fn(),
		unregisterAll: vi.fn(),
	},
}));

vi.mock("./windows", () => ({
	getHudOverlayWindow: () => null,
}));

import { isValidElectronAccelerator } from "./globalShortcuts";
import { acceleratorFromEvent } from "../src/components/video-editor/dashboard/DashboardSettings";

describe("global shortcuts validation and event mapping", () => {
	it("accepts valid Electron accelerators and rejects malformed ones", () => {
		expect(isValidElectronAccelerator("Control+Alt+R")).toBe(true);
		expect(isValidElectronAccelerator("Control+Shift+F9")).toBe(true);
		expect(isValidElectronAccelerator("Control+Alt+Space")).toBe(true);
		expect(isValidElectronAccelerator("Control+Alt+Up")).toBe(true);

		expect(isValidElectronAccelerator("Control+Alt+ ")).toBe(false);
		expect(isValidElectronAccelerator("Control+Alt+ArrowUp")).toBe(false);
		expect(isValidElectronAccelerator("Control+Alt+Dead")).toBe(false);
		expect(isValidElectronAccelerator("R")).toBe(false);
		expect(isValidElectronAccelerator("")).toBe(false);
	});

	it("normalizes keyboard events to valid Electron accelerators", () => {
		expect(
			acceleratorFromEvent({
				ctrlKey: true,
				altKey: true,
				shiftKey: false,
				metaKey: false,
				key: " ",
				code: "Space",
			}),
		).toBe("Control+Alt+Space");

		expect(
			acceleratorFromEvent({
				ctrlKey: true,
				altKey: false,
				shiftKey: true,
				metaKey: false,
				key: "!",
				code: "Digit1",
			}),
		).toBe("Control+Shift+1");

		expect(
			acceleratorFromEvent({
				ctrlKey: true,
				altKey: true,
				shiftKey: false,
				metaKey: false,
				key: "ArrowUp",
				code: "ArrowUp",
			}),
		).toBe("Control+Alt+Up");

		expect(
			acceleratorFromEvent({
				ctrlKey: true,
				altKey: true,
				shiftKey: false,
				metaKey: false,
				key: "Dead",
				code: "BracketLeft",
			}),
		).toBeNull();
	});
});
