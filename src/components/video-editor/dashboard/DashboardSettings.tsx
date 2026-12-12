import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
	type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { useScopedT } from "@/contexts/I18nContext";
import { supportsHudCaptureProtection } from "@/lib/hudCaptureProtection";
import { SettingsRow } from "../SettingsRow";
import { SettingsCategory, SettingsSections } from "../SettingsSections";

export const DashboardSettingsContext = createContext<ReactNode>(null);

const formatBytes = (bytes: number) => {
	if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
	const gb = bytes / 1024 ** 3;
	if (gb >= 1) return `${gb.toFixed(1)} GB`;
	return `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
};

const SPECIAL_CODE_MAP: Record<string, string> = {
	Space: "Space",
	Tab: "Tab",
	Backspace: "Backspace",
	Delete: "Delete",
	Insert: "Insert",
	Enter: "Return",
	Escape: "Escape",
	ArrowUp: "Up",
	ArrowDown: "Down",
	ArrowLeft: "Left",
	ArrowRight: "Right",
	Home: "Home",
	End: "End",
	PageUp: "PageUp",
	PageDown: "PageDown",
	Minus: "Minus",
	Equal: "Plus",
	PrintScreen: "PrintScreen",
};

const IGNORED_KEYS = new Set([
	"Control",
	"Alt",
	"Shift",
	"Meta",
	"AltGraph",
	"Dead",
	"Process",
	"Unidentified",
]);

export function acceleratorFromEvent(event: {
	ctrlKey: boolean;
	altKey: boolean;
	shiftKey: boolean;
	metaKey: boolean;
	key: string;
	code?: string;
}): string | null {
	if (IGNORED_KEYS.has(event.key)) return null;
	const modifiers: string[] = [];
	if (event.ctrlKey) modifiers.push("Control");
	if (event.altKey) modifiers.push("Alt");
	if (event.shiftKey) modifiers.push("Shift");
	if (event.metaKey) modifiers.push("Super");
	if (modifiers.length === 0) return null;

	const code = event.code ?? "";
	let normalizedKey: string | null = null;
	if (/^Key[A-Z]$/.test(code)) {
		normalizedKey = code.slice(3);
	} else if (/^Digit[0-9]$/.test(code)) {
		normalizedKey = code.slice(5);
	} else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) {
		normalizedKey = code;
	} else if (/^Numpad[0-9]$/.test(code)) {
		normalizedKey = `num${code.slice(6)}`;
	} else if (SPECIAL_CODE_MAP[code]) {
		normalizedKey = SPECIAL_CODE_MAP[code];
	} else if (SPECIAL_CODE_MAP[event.key]) {
		normalizedKey = SPECIAL_CODE_MAP[event.key];
	} else if (/^[a-zA-Z0-9]$/.test(event.key)) {
		normalizedKey = event.key.toUpperCase();
	} else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(event.key)) {
		normalizedKey = event.key;
	}

	if (!normalizedKey) return null;
	return [...modifiers, normalizedKey].join("+");
}

const numberInputClass =
	"h-8 w-20 rounded-md border border-foreground/15 bg-background px-2 text-sm text-foreground";
const selectClass =
	"h-8 rounded-md border border-foreground/15 bg-background px-2 text-sm text-foreground";

export function DashboardSettings({ onImportFile }: { onImportFile: () => Promise<void> }) {
	const t = useScopedT("settings");
	const settingsContent = useContext(DashboardSettingsContext);
	const [directory, setDirectory] = useState("");
	const [recordings, setRecordings] = useState("");
	const [hideHud, setHideHud] = useState(true);
	const [captureSupported, setCaptureSupported] = useState(false);
	const [busy, setBusy] = useState(false);
	const [captureFps, setCaptureFps] = useState<30 | 60>(60);
	const [previewProxyEnabled, setPreviewProxyEnabled] = useState(true);
	const [autoStopMinutes, setAutoStopMinutes] = useState(0);
	const savedAutoStopRef = useRef(0);
	const [lowDiskWarnGb, setLowDiskWarnGb] = useState(2);
	const savedLowDiskRef = useRef(2);
	const [storage, setStorage] = useState<{ bytes: number; recordings: number } | null>(null);
	const [globalShortcuts, setGlobalShortcuts] = useState<{
		enabled: boolean;
		toggleRecording: string;
		pauseRecording: string;
	}>({ enabled: false, toggleRecording: "Control+Alt+R", pauseRecording: "Control+Alt+P" });
	const [purgeDays, setPurgeDays] = useState(30);
	const [purgeConfirmOpen, setPurgeConfirmOpen] = useState(false);

	const run = async (action: () => Promise<void>) => {
		setBusy(true);
		try {
			await action();
		} catch (error) {
			toast.error(String(error));
		} finally {
			setBusy(false);
		}
	};

	const refreshStorageUsage = useCallback(async () => {
		const usage = await window.electronAPI.getRecordingsStorageUsage();
		if (
			usage.success &&
			typeof usage.bytes === "number" &&
			typeof usage.recordings === "number"
		) {
			setStorage({ bytes: usage.bytes, recordings: usage.recordings });
		}
	}, []);

	useEffect(() => {
		let active = true;
		void Promise.all([
			window.electronAPI.getRecordingPreferences(),
			window.electronAPI.getRecordingsStorageUsage(),
			window.electronAPI.getGlobalShortcuts(),
		]).then(([prefs, usage, shortcuts]) => {
			if (!active) return;
			if (prefs) {
				if (prefs.captureFps === 30 || prefs.captureFps === 60) {
					setCaptureFps(prefs.captureFps);
				}
				if (typeof prefs.previewProxyEnabled === "boolean") {
					setPreviewProxyEnabled(prefs.previewProxyEnabled);
				}
				if (typeof prefs.autoStopMinutes === "number") {
					setAutoStopMinutes(prefs.autoStopMinutes);
					savedAutoStopRef.current = prefs.autoStopMinutes;
				}
				if (typeof prefs.lowDiskWarnGb === "number") {
					setLowDiskWarnGb(prefs.lowDiskWarnGb);
					savedLowDiskRef.current = prefs.lowDiskWarnGb;
				}
			}
			if (
				usage.success &&
				typeof usage.bytes === "number" &&
				typeof usage.recordings === "number"
			) {
				setStorage({ bytes: usage.bytes, recordings: usage.recordings });
			}
			if (shortcuts.success && shortcuts.settings) setGlobalShortcuts(shortcuts.settings);
		});
		return () => {
			active = false;
		};
	}, []);

	useEffect(() => {
		let active = true;
		void Promise.all([
			window.electronAPI.getRecordingsDirectory(),
			window.electronAPI.getHudOverlayCaptureProtection(),
			window.electronAPI.getPlatform(),
		])
			.then(([dirResult, protection, platform]) => {
				if (!active) return;
				if (dirResult.success) setRecordings(dirResult.path);
				if (protection.success) setHideHud(protection.enabled);
				setCaptureSupported(supportsHudCaptureProtection(platform));
			})
			.catch((error) => toast.error(String(error)));
		return () => {
			active = false;
		};
	}, []);

	const saveAutoStopMinutes = () => {
		const clamped = Math.min(600, Math.max(0, Math.round(autoStopMinutes)));
		if (clamped !== autoStopMinutes) setAutoStopMinutes(clamped);
		if (clamped === savedAutoStopRef.current) return;
		void run(async () => {
			const result = await window.electronAPI.setRecordingPreferences({
				autoStopMinutes: clamped,
			});
			if (!result.success) throw Error(t("local.autoStopSaveError", "Could not save the limit"));
			savedAutoStopRef.current = clamped;
			toast.success(t("local.autoStopUpdated", "Auto-stop updated"));
		});
	};

	const saveLowDiskWarnGb = () => {
		const clamped = Math.min(100, Math.max(0, Math.round(lowDiskWarnGb)));
		if (clamped !== lowDiskWarnGb) setLowDiskWarnGb(clamped);
		if (clamped === savedLowDiskRef.current) return;
		void run(async () => {
			const result = await window.electronAPI.setRecordingPreferences({
				lowDiskWarnGb: clamped,
			});
			if (!result.success)
				throw Error(t("local.lowDiskSaveError", "Could not save the disk warning"));
			savedLowDiskRef.current = clamped;
			toast.success(t("local.lowDiskUpdated", "Disk warning updated"));
		});
	};

	const executePurge = () => {
		setPurgeConfirmOpen(false);
		void run(async () => {
			const result = await window.electronAPI.purgeOldRecordings(purgeDays);
			if (!result.success)
				throw Error(result.error ?? t("local.purgeError", "Could not delete recordings"));
			toast.success(
				t("local.purgeDone", "Moved {{count}} recording(s) to Recycle Bin ({{size}})", {
					count: String(result.removed ?? 0),
					size: formatBytes(result.freedBytes ?? 0),
				}),
			);
			await refreshStorageUsage();
		});
	};

	return (
		<section
			aria-label={t("local.dashboardSettingsAria", "Dashboard settings")}
			className="dashboard-settings max-w-2xl py-10"
		>
			<h1 className="mb-8 text-lg font-semibold">{t("local.title", "Settings")}</h1>
			<SettingsSections categories={["general", "permissions", "motion", "recording", "files"]}>
				<SettingsCategory category={["general", "permissions", "motion"]}>
					{settingsContent}
				</SettingsCategory>
				<SettingsCategory category="files">
					<SettingsRow title={t("local.openVideoOrProject", "Open video or project")}>
						<Button
							variant="secondary"
							size="sm"
							disabled={busy}
							onClick={() => void run(onImportFile)}
						>
							{t("local.openFile", "Open file")}
						</Button>
					</SettingsRow>
					<SettingsRow
						title={t("local.recordingsStorage", "Recordings storage")}
						description={
							storage
								? t("local.storageSummary", "{{size}} in {{count}} recording(s)", {
										size: formatBytes(storage.bytes),
										count: String(storage.recordings),
									})
								: t("local.calculating", "Calculating…")
						}
					>
						<Button
							variant="secondary"
							size="sm"
							disabled={busy}
							onClick={() =>
								void run(async () => {
									if (recordings) await window.electronAPI.revealInFolder(recordings);
								})
							}
						>
							{t("local.openFolder", "Open folder")}
						</Button>
					</SettingsRow>
					<SettingsRow
						title={t("local.deleteOldRecordings", "Delete old recordings")}
						description={t(
							"local.deleteOldRecordingsDesc",
							"Moves old videos and sidecars to the Recycle Bin. Anything from the last hour is kept.",
						)}
					>
						<div className="flex items-center gap-2">
							<select
								value={purgeDays}
								disabled={busy}
								aria-label={t("local.deleteOlderThanAria", "Delete recordings older than")}
								className={selectClass}
								onChange={(event) => setPurgeDays(Number(event.target.value))}
							>
								<option value={7}>{t("local.days7", "7 days")}</option>
								<option value={30}>{t("local.days30", "30 days")}</option>
								<option value={90}>{t("local.days90", "90 days")}</option>
							</select>
							<Button
								variant="secondary"
								size="sm"
								disabled={busy}
								onClick={() => setPurgeConfirmOpen(true)}
							>
								{t("local.delete", "Delete")}
							</Button>
						</div>
					</SettingsRow>
					<SettingsRow
						title={t("local.projectsFolder", "Projects folder")}
						description={
							directory ||
							t("local.projectsAutoSave", "Named projects save automatically.")
						}
					>
						<Button
							variant="secondary"
							size="sm"
							onClick={async () => {
								try {
									const result = await window.electronAPI.getProjectsDirectory();
									if (!result.success || !result.path)
										throw Error(
											t(
												"local.openProjectsFolderError",
												"Could not open projects folder",
											),
										);
									setDirectory(result.path);
									await window.electronAPI.revealInFolder(result.path);
								} catch (e) {
									toast.error(String(e));
								}
							}}
						>
							{t("local.showFolder", "Show folder")}
						</Button>
					</SettingsRow>
					<p className="text-xs text-muted-foreground">
						{t(
							"local.projectsNote",
							"Named projects save automatically. Previews refresh when you return to Projects.",
						)}
					</p>
				</SettingsCategory>
				<SettingsCategory category="recording">
					<SettingsRow
						title={t("local.recordingsFolder", "Recordings folder")}
						description={
							<span className="block truncate" title={recordings}>
								{recordings}
							</span>
						}
					>
						<Button
							variant="secondary"
							size="sm"
							disabled={busy}
							onClick={() =>
								void run(async () => {
									const result =
										await window.electronAPI.chooseRecordingsDirectory();
									if (result.canceled) return;
									if (!result.success || !result.path)
										throw Error(
											t(
												"local.changeRecordingsFolderError",
												"Could not change recordings folder",
											),
										);
									setRecordings(result.path);
									await refreshStorageUsage();
								})
							}
						>
							{t("local.changeFolder", "Change folder")}
						</Button>
					</SettingsRow>
					<SettingsRow
						title={t("local.captureFps", "Capture frame rate")}
						description={t(
							"local.captureFpsDesc",
							"30 fps produces smaller files and lower CPU load; 60 fps is smoother for motion.",
						)}
					>
						<select
							value={captureFps}
							disabled={busy}
							aria-label={t("local.captureFps", "Capture frame rate")}
							className={selectClass}
							onChange={(event) => {
								const nextFps = Number(event.target.value) === 30 ? 30 : 60;
								setCaptureFps(nextFps);
								void run(async () => {
									const result = await window.electronAPI.setRecordingPreferences({
										captureFps: nextFps,
									});
									if (!result.success)
										throw Error(
											t(
												"local.captureFpsSaveError",
												"Could not save frame rate",
											),
										);
									toast.success(
										t("local.captureFpsUpdated", "Capture frame rate set to {{fps}} fps", {
											fps: String(nextFps),
										}),
									);
								});
							}}
						>
							<option value={60}>60 fps</option>
							<option value={30}>30 fps</option>
						</select>
					</SettingsRow>
					<SettingsRow
						title={t("local.previewProxy", "Smooth 4K editor preview")}
						description={t(
							"local.previewProxyDesc",
							"Automatically caches a 1080p proxy for >1080p videos in the editor. Exports always use the full-resolution original.",
						)}
					>
						<Switch
							aria-label={t("local.previewProxy", "Smooth 4K editor preview")}
							checked={previewProxyEnabled}
							disabled={busy}
							onCheckedChange={(enabled) => {
								setPreviewProxyEnabled(enabled);
								void run(async () => {
									const result = await window.electronAPI.setRecordingPreferences({
										previewProxyEnabled: enabled,
									});
									if (!result.success)
										throw Error(
											t(
												"local.previewProxySaveError",
												"Could not save preview proxy preference",
											),
										);
								});
							}}
						/>
					</SettingsRow>
					{captureSupported && (
						<SettingsRow
							title={t("local.hideHud", "Hide HUD from recordings")}
							description={t(
								"local.hideHudDesc",
								"Only while recording. The idle HUD stays visible in captures.",
							)}
						>
							<Switch
								aria-label={t("local.hideHud", "Hide HUD from recordings")}
								checked={hideHud}
								disabled={busy}
								onCheckedChange={(enabled) =>
									void run(async () => {
										const result =
											await window.electronAPI.setHudOverlayCaptureProtection(
												enabled,
											);
										if (!result.success)
											throw Error(
												t(
													"local.hideHudError",
													"Could not update capture protection",
												),
											);
										setHideHud(result.enabled);
									})
								}
							/>
						</SettingsRow>
					)}
					<SettingsRow
						title={t("local.autoStop", "Stop recording automatically")}
						description={t(
							"local.autoStopDesc",
							"Minutes (pauses do not count). Use 0 to record without a limit.",
						)}
					>
						<input
							type="number"
							min={0}
							max={600}
							value={autoStopMinutes}
							disabled={busy}
							aria-label={t("local.autoStopAria", "Auto-stop minutes")}
							className={numberInputClass}
							onChange={(event) =>
								setAutoStopMinutes(Math.max(0, Number(event.target.value) || 0))
							}
							onBlur={saveAutoStopMinutes}
							onKeyDown={(event) => {
								if (event.key === "Enter") {
									event.currentTarget.blur();
								}
							}}
						/>
					</SettingsRow>
					<SettingsRow
						title={t("local.lowDisk", "Low disk warning")}
						description={t(
							"local.lowDiskDesc",
							"Notify when the recordings drive has less than this many GB free. Use 0 to disable.",
						)}
					>
						<input
							type="number"
							min={0}
							max={100}
							value={lowDiskWarnGb}
							disabled={busy}
							aria-label={t("local.lowDiskAria", "Low disk warning GB")}
							className={numberInputClass}
							onChange={(event) =>
								setLowDiskWarnGb(Math.max(0, Number(event.target.value) || 0))
							}
							onBlur={saveLowDiskWarnGb}
							onKeyDown={(event) => {
								if (event.key === "Enter") {
									event.currentTarget.blur();
								}
							}}
						/>
					</SettingsRow>
					<SettingsRow
						title={t("local.globalShortcuts", "Global shortcuts")}
						description={t(
							"local.globalShortcutsDesc",
							"Start or stop a recording without focusing Recordly.",
						)}
					>
						<Switch
							aria-label={t("local.enableGlobalShortcuts", "Enable global shortcuts")}
							checked={globalShortcuts.enabled}
							disabled={busy}
							onCheckedChange={(enabled) =>
								void run(async () => {
									const result = await window.electronAPI.setGlobalShortcuts({
										enabled,
									});
									if (!result.success)
										throw Error(
											result.error ??
												t(
													"local.globalShortcutsError",
													"Could not update global shortcuts",
												),
										);
									if (result.settings) setGlobalShortcuts(result.settings);
									if (result.failed?.length)
										toast.error(
											t(
												"local.shortcutInUse",
												"Already used by another app: {{keys}}",
												{ keys: result.failed.join(", ") },
											),
										);
								})
							}
						/>
					</SettingsRow>
					<SettingsRow
						title={t("local.startStopShortcut", "Start / stop")}
						description={t(
							"local.shortcutPrompt",
							"Press a modifier + key combination (e.g. Ctrl+Alt+R).",
						)}
					>
						<input
							readOnly
							value={globalShortcuts.toggleRecording}
							disabled={busy || !globalShortcuts.enabled}
							aria-label={t("local.startStopShortcutAria", "Global start stop shortcut")}
							className="h-8 w-44 rounded-md border border-foreground/15 bg-background px-2 text-sm text-foreground"
							onKeyDown={(event) => {
								const accelerator = acceleratorFromEvent(event);
								if (!accelerator) return;
								event.preventDefault();
								void run(async () => {
									const result = await window.electronAPI.setGlobalShortcuts({
										toggleRecording: accelerator,
									});
									if (!result.success)
										throw Error(
											result.error ??
												t(
													"local.saveShortcutError",
													"Could not save the shortcut",
												),
										);
									if (result.settings) setGlobalShortcuts(result.settings);
									if (result.failed?.length)
										toast.error(
											t(
												"local.shortcutInUse",
												"Already used by another app: {{keys}}",
												{ keys: result.failed.join(", ") },
											),
										);
								});
							}}
						/>
					</SettingsRow>
					<SettingsRow
						title={t("local.pauseResumeShortcut", "Pause / resume")}
						description={t("local.pauseResumeDesc", "Toggle pause while recording.")}
					>
						<input
							readOnly
							value={globalShortcuts.pauseRecording}
							disabled={busy || !globalShortcuts.enabled}
							aria-label={t("local.pauseResumeShortcutAria", "Global pause resume shortcut")}
							className="h-8 w-44 rounded-md border border-foreground/15 bg-background px-2 text-sm text-foreground"
							onKeyDown={(event) => {
								const accelerator = acceleratorFromEvent(event);
								if (!accelerator) return;
								event.preventDefault();
								void run(async () => {
									const result = await window.electronAPI.setGlobalShortcuts({
										pauseRecording: accelerator,
									});
									if (!result.success)
										throw Error(
											result.error ??
												t(
													"local.saveShortcutError",
													"Could not save the shortcut",
												),
										);
									if (result.settings) setGlobalShortcuts(result.settings);
									if (result.failed?.length)
										toast.error(
											t(
												"local.shortcutInUse",
												"Already used by another app: {{keys}}",
												{ keys: result.failed.join(", ") },
											),
										);
								});
							}}
						/>
					</SettingsRow>
				</SettingsCategory>
			</SettingsSections>

			<Dialog open={purgeConfirmOpen} onOpenChange={setPurgeConfirmOpen}>
				<DialogContent className="max-w-md">
					<DialogHeader>
						<DialogTitle>
							{t("local.purgeConfirmTitle", "Move old recordings to Recycle Bin?")}
						</DialogTitle>
						<DialogDescription>
							{t(
								"local.purgeConfirmDesc",
								"Recordings and sidecars older than {{days}} days will be moved to the Recycle Bin. Anything modified in the last hour is kept.",
								{ days: String(purgeDays) },
							)}
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => setPurgeConfirmOpen(false)}
						>
							{t("local.cancel", "Cancel")}
						</Button>
						<Button type="button" onClick={executePurge} disabled={busy}>
							{t("local.purgeConfirmAction", "Move to Recycle Bin")}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</section>
	);
}
