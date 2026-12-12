import fs from "node:fs/promises";
import path from "node:path";
import { globalShortcut } from "electron";
import { USER_DATA_PATH } from "./appPaths";
import { getHudOverlayWindow } from "./windows";
import { parseJsonWithByteOrderMark } from "./ipc/utils";

export interface GlobalShortcutSettings {
	enabled: boolean;
	/** Electron accelerator, e.g. "Control+Alt+R". */
	toggleRecording: string;
	pauseRecording: string;
}

export const DEFAULT_GLOBAL_SHORTCUTS: GlobalShortcutSettings = {
	enabled: false,
	toggleRecording: "Control+Alt+R",
	pauseRecording: "Control+Alt+P",
};

const SETTINGS_FILE = path.join(USER_DATA_PATH, "global-shortcuts.json");

const REGISTERED_ACCELERATORS = new Set<string>();

const VALID_MODIFIERS = new Set([
	"Command",
	"Cmd",
	"Control",
	"Ctrl",
	"CommandOrControl",
	"CmdOrCtrl",
	"Alt",
	"Option",
	"AltGr",
	"Shift",
	"Super",
	"Meta",
]);

const VALID_SPECIAL_KEYS = new Set([
	"Space",
	"Tab",
	"Capslock",
	"Numlock",
	"Scrolllock",
	"Backspace",
	"Delete",
	"Insert",
	"Return",
	"Enter",
	"Up",
	"Down",
	"Left",
	"Right",
	"Home",
	"End",
	"PageUp",
	"PageDown",
	"Escape",
	"Esc",
	"Plus",
	"Minus",
	"PrintScreen",
	"VolumeUp",
	"VolumeDown",
	"VolumeMute",
	"MediaNextTrack",
	"MediaPreviousTrack",
	"MediaStop",
	"MediaPlayPause",
]);

export function isValidElectronAccelerator(accelerator: string): boolean {
	if (typeof accelerator !== "string") return false;
	const parts = accelerator
		.split("+")
		.map((part) => part.trim())
		.filter(Boolean);
	if (parts.length < 2) return false;
	const key = parts[parts.length - 1];
	const modifiers = parts.slice(0, -1);
	if (!modifiers.every((mod) => VALID_MODIFIERS.has(mod))) return false;
	if (/^[A-Z0-9]$/.test(key)) return true;
	if (/^F([1-9]|1[0-9]|2[0-4])$/.test(key)) return true;
	if (/^num[0-9]$/.test(key)) return true;
	return VALID_SPECIAL_KEYS.has(key);
}

export async function readGlobalShortcutSettings(): Promise<GlobalShortcutSettings> {
	try {
		const content = await fs.readFile(SETTINGS_FILE, "utf-8");
		const parsed = parseJsonWithByteOrderMark<Partial<GlobalShortcutSettings>>(content);
		return {
			enabled: parsed.enabled === true,
			toggleRecording:
				typeof parsed.toggleRecording === "string" &&
				isValidElectronAccelerator(parsed.toggleRecording)
					? parsed.toggleRecording
					: DEFAULT_GLOBAL_SHORTCUTS.toggleRecording,
			pauseRecording:
				typeof parsed.pauseRecording === "string" &&
				isValidElectronAccelerator(parsed.pauseRecording)
					? parsed.pauseRecording
					: DEFAULT_GLOBAL_SHORTCUTS.pauseRecording,
		};
	} catch {
		return { ...DEFAULT_GLOBAL_SHORTCUTS };
	}
}

export async function resolveNextGlobalShortcutSettings(
	patch: Partial<GlobalShortcutSettings>,
): Promise<{ settings: GlobalShortcutSettings; invalid: string[] }> {
	const current = await readGlobalShortcutSettings();
	const invalid: string[] = [];

	let toggleRecording = current.toggleRecording;
	if (patch.toggleRecording !== undefined) {
		const trimmed = patch.toggleRecording.trim();
		if (isValidElectronAccelerator(trimmed)) {
			toggleRecording = trimmed;
		} else {
			invalid.push(trimmed || "(empty)");
		}
	}

	let pauseRecording = current.pauseRecording;
	if (patch.pauseRecording !== undefined) {
		const trimmed = patch.pauseRecording.trim();
		if (isValidElectronAccelerator(trimmed)) {
			pauseRecording = trimmed;
		} else {
			invalid.push(trimmed || "(empty)");
		}
	}

	return {
		settings: {
			enabled: patch.enabled ?? current.enabled,
			toggleRecording,
			pauseRecording,
		},
		invalid,
	};
}

export async function writeGlobalShortcutSettings(
	next: GlobalShortcutSettings,
): Promise<GlobalShortcutSettings> {
	await fs.mkdir(path.dirname(SETTINGS_FILE), { recursive: true });
	await fs.writeFile(SETTINGS_FILE, JSON.stringify(next, null, 2), "utf-8");
	return next;
}

function sendToHud(action: "toggle-recording" | "pause-resume") {
	const hud = getHudOverlayWindow();
	if (!hud || hud.isDestroyed() || !hud.isVisible()) return;
	hud.webContents.send("hud-global-shortcut", action);
}

function safeRegister(accelerator: string, callback: () => void): boolean {
	if (!isValidElectronAccelerator(accelerator)) return false;
	try {
		const ok = globalShortcut.register(accelerator, callback);
		if (ok) REGISTERED_ACCELERATORS.add(accelerator);
		return ok;
	} catch (error) {
		console.warn("[global-shortcuts] invalid accelerator:", accelerator, error);
		return false;
	}
}

/**
 * (Re)registers the global accelerators. Returns the ones the OS refused, which
 * usually means another app already owns that combination.
 */
export function applyGlobalShortcuts(settings: GlobalShortcutSettings): string[] {
	unregisterGlobalShortcuts();
	if (!settings.enabled) return [];
	const failed: string[] = [];
	if (!safeRegister(settings.toggleRecording, () => sendToHud("toggle-recording"))) {
		failed.push(settings.toggleRecording);
	}
	if (settings.pauseRecording && settings.pauseRecording !== settings.toggleRecording) {
		if (!safeRegister(settings.pauseRecording, () => sendToHud("pause-resume"))) {
			failed.push(settings.pauseRecording);
		}
	}
	return failed;
}

export function unregisterGlobalShortcuts() {
	for (const accelerator of REGISTERED_ACCELERATORS) {
		try {
			globalShortcut.unregister(accelerator);
		} catch {
			// Ignore already-unregistered or invalid entries on shutdown.
		}
	}
	REGISTERED_ACCELERATORS.clear();
}
