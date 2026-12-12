import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";
import { ErrorReportButton } from "@/components/feedback/ErrorReportButton";
import { LocalizedError } from "@/components/feedback/LocalizedError";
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
import { useI18n, useScopedT } from "@/contexts/I18nContext";
import { supportsHudCaptureProtection } from "@/lib/hudCaptureProtection";
import { SettingsRow } from "../SettingsRow";
import { SettingsCategory, type SettingsSection, SettingsSections } from "../SettingsSections";
import { AppUpdateSettings } from "./AppUpdateSettings";
import { ThemeAppearancePicker } from "./ThemeAppearancePicker";
import "./DashboardSettings.css";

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

export function DashboardSettings({
	onImportFile,
	initialCategory = "general",
}: {
	onImportFile: () => Promise<void>;
	initialCategory?: SettingsSection;
}) {
	const { t } = useI18n();
	const tSettings = useScopedT("settings");
	const settingsContent = useContext(DashboardSettingsContext);
	const [directory, setDirectory] = useState("");
	const [recordings, setRecordings] = useState("");
	const [hideHud, setHideHud] = useState<boolean>();
	const [captureSupported, setCaptureSupported] = useState(false);
	const [busy, setBusy] = useState<string>();
	const [feedback, setFeedback] = useState<{ area: string; error?: string; message?: string }>();
	const [reload, setReload] = useState(0);
	const [folderErrors, setFolderErrors] = useState<Record<string, string>>({});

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

	const run = async (area: string, action: () => Promise<void>) => {
		if (busy) return;
		setBusy(area);
		setFeedback(undefined);
		try {
			await action();
		} catch (error) {
			setFeedback({ area, error: error instanceof Error ? error.message : String(error) });
		} finally {
			setBusy(undefined);
		}
	};

	const refreshStorageUsage = useCallback(async () => {
		try {
			const usage = await window.electronAPI.getRecordingsStorageUsage();
			if (
				usage.success &&
				typeof usage.bytes === "number" &&
				typeof usage.recordings === "number"
			) {
				setStorage({ bytes: usage.bytes, recordings: usage.recordings });
			}
		} catch {
			// Ignore storage refresh errors.
		}
	}, []);

	useEffect(() => {
		let active = true;
		void Promise.all([
			window.electronAPI.getRecordingPreferences(),
			window.electronAPI.getRecordingsStorageUsage(),
			window.electronAPI.getGlobalShortcuts(),
		])
			.then(([prefs, usage, shortcuts]) => {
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
				if (shortcuts.success && shortcuts.settings) {
					setGlobalShortcuts(shortcuts.settings);
				}
			})
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, []);

	// biome-ignore lint/correctness/useExhaustiveDependencies: reload explicitly retries location reads after a failure.
	useEffect(() => {
		let active = true;
		const loadFolder = async (
			area: string,
			get: () => Promise<{ success: boolean; path?: string }>,
			set: (path: string) => void,
		) => {
			try {
				const result = await get();
				if (!result.success || !result.path)
					throw Error(
						t(
							"settings.appPreferences.folderUnavailable",
							"Folder location is unavailable.",
						),
					);
				if (active) {
					set(result.path);
					setFolderErrors((errors) => ({ ...errors, [area]: "" }));
				}
			} catch (error) {
				if (active)
					setFolderErrors((errors) => ({
						...errors,
						[area]: error instanceof Error ? error.message : String(error),
					}));
			}
		};
		void loadFolder(
			"recordings",
			() => window.electronAPI.getRecordingsDirectory(),
			setRecordings,
		);
		void loadFolder("projects", () => window.electronAPI.getProjectsDirectory(), setDirectory);
		void (async () => {
			try {
				const [protection, platform] = await Promise.all([
					window.electronAPI.getHudOverlayCaptureProtection(),
					window.electronAPI.getPlatform(),
				]);
				if (!active) return;
				setCaptureSupported(supportsHudCaptureProtection(platform));
				if (!protection.success)
					throw Error(
						t(
							"settings.dashboard.captureProtectionFailed",
							"Could not load recording control visibility.",
						),
					);
				setHideHud(protection.enabled);
			} catch (error) {
				if (active)
					setFeedback({
						area: "hud",
						error: error instanceof Error ? error.message : String(error),
					});
			}
		})();
		return () => {
			active = false;
		};
	}, [t, reload]);

	const status = (area: string) =>
		feedback?.area === area ? (
			<p
				role={feedback.error ? "alert" : "status"}
				className={`settings-inline-feedback ${feedback.error ? "text-danger" : "text-success"}`}
			>
				{feedback.error ? <LocalizedError error={feedback.error} /> : feedback.message}
				{feedback.error && <ErrorReportButton error={feedback.error} context="settings" />}
			</p>
		) : null;

	const openFolder = async (kind: "recordings" | "projects") => {
		const result = await (kind === "recordings"
			? window.electronAPI.openRecordingsFolder()
			: window.electronAPI.openProjectsDirectory());
		if (result && !result.success)
			throw Error(
				result.message ||
					result.error ||
					t(
						kind === "recordings"
							? "settings.dashboard.openRecordingsFailed"
							: "settings.dashboard.openProjectsFailed",
						"Could not open folder",
					),
			);
	};

	const saveAutoStopMinutes = () => {
		const clamped = Math.min(600, Math.max(0, Math.round(autoStopMinutes)));
		if (clamped !== autoStopMinutes) setAutoStopMinutes(clamped);
		if (clamped === savedAutoStopRef.current) return;
		void run("local-recording", async () => {
			const result = await window.electronAPI.setRecordingPreferences({
				autoStopMinutes: clamped,
			});
			if (!result.success)
				throw Error(tSettings("local.autoStopSaveError", "Could not save the limit"));
			savedAutoStopRef.current = clamped;
			toast.success(tSettings("local.autoStopUpdated", "Auto-stop updated"));
		});
	};

	const saveLowDiskWarnGb = () => {
		const clamped = Math.min(100, Math.max(0, Math.round(lowDiskWarnGb)));
		if (clamped !== lowDiskWarnGb) setLowDiskWarnGb(clamped);
		if (clamped === savedLowDiskRef.current) return;
		void run("local-recording", async () => {
			const result = await window.electronAPI.setRecordingPreferences({
				lowDiskWarnGb: clamped,
			});
			if (!result.success)
				throw Error(tSettings("local.lowDiskSaveError", "Could not save the disk warning"));
			savedLowDiskRef.current = clamped;
			toast.success(tSettings("local.lowDiskUpdated", "Disk warning updated"));
		});
	};

	const executePurge = () => {
		setPurgeConfirmOpen(false);
		void run("purge", async () => {
			const result = await window.electronAPI.purgeOldRecordings(purgeDays);
			if (!result.success)
				throw Error(
					result.error ?? tSettings("local.purgeError", "Could not delete recordings"),
				);
			toast.success(
				tSettings("local.purgeDone", "Moved {{count}} recording(s) to Recycle Bin ({{size}})", {
					count: String(result.removed ?? 0),
					size: formatBytes(result.freedBytes ?? 0),
				}),
			);
			await refreshStorageUsage();
		});
	};

	const resolvedInitialCategory =
		initialCategory === "appearance" ||
		initialCategory === "files" ||
		initialCategory === "updates" ||
		initialCategory === "account"
			? "general"
			: initialCategory === "permissions"
				? "recording"
				: initialCategory;

	return (
		<section
			aria-label={t("settings.dashboard.label", "Dashboard settings")}
			className="dashboard-settings"
		>
			<h1 className="dashboard-settings-title">
				{t("settings.dashboard.title", "Settings")}
			</h1>
			<SettingsSections
				variant="tabs"
				initialCategory={resolvedInitialCategory}
				categories={[
					"general",
					"recording",
					"motion",
					"shortcuts",
					...(import.meta.env.DEV ? ["developer" as const] : []),
				]}
			>
				<SettingsCategory category="general">
					<header className="dashboard-settings-group">
						<h2>{t("settings.categories.general", "General")}</h2>
					</header>
					<div className="settings-appearance settings-group">
						<SettingsRow
							title={t("settings.appPreferences.appearance", "Appearance")}
							stacked
						>
							<ThemeAppearancePicker />
						</SettingsRow>
					</div>
				</SettingsCategory>
				<SettingsCategory category="shortcuts">
					<header className="dashboard-settings-group">
						<h2>{t("settings.categories.shortcuts", "Shortcuts")}</h2>
					</header>
				</SettingsCategory>
				<SettingsCategory category="recording">
					<header className="dashboard-settings-group">
						<h2>{t("settings.categories.recording", "Recording")}</h2>
						<p>
							{t(
								"settings.appPreferences.recordingDescription",
								"These preferences apply to new recordings.",
							)}
						</p>
					</header>
				</SettingsCategory>
				<SettingsCategory category="motion">
					<header className="dashboard-settings-group">
						<h2>{t("settings.categories.motion", "Motion")}</h2>
						<p>
							{t(
								"settings.appPreferences.motionScope",
								"Changes affect this project and are remembered for new projects. Saved projects keep their own settings.",
							)}
						</p>
					</header>
				</SettingsCategory>
				<SettingsCategory category="developer">
					<header className="dashboard-settings-group">
						<h2>{t("settings.effects.devSection", "Dev")}</h2>
					</header>
				</SettingsCategory>
				<SettingsCategory
					category={[
						"general",
						"shortcuts",
						"permissions",
						"recording",
						"motion",
						"developer",
					]}
				>
					{settingsContent}
				</SettingsCategory>
				<SettingsCategory category="shortcuts">
					<div className="settings-group">
						<div className="settings-item">
							<SettingsRow
								title={tSettings("local.globalShortcuts", "Global shortcuts")}
								descriptionInline
								description={tSettings(
									"local.globalShortcutsDesc",
									"Start or stop a recording without focusing Recordly.",
								)}
							>
								<Switch
									aria-label={tSettings(
										"local.enableGlobalShortcuts",
										"Enable global shortcuts",
									)}
									checked={globalShortcuts.enabled}
									disabled={Boolean(busy)}
									onCheckedChange={(enabled) =>
										void run("global-shortcuts", async () => {
											const result =
												await window.electronAPI.setGlobalShortcuts({
													enabled,
												});
											if (!result.success)
												throw Error(
													result.error ??
														tSettings(
															"local.globalShortcutsError",
															"Could not update global shortcuts",
														),
												);
											if (result.settings) setGlobalShortcuts(result.settings);
											if (result.failed?.length)
												toast.error(
													tSettings(
														"local.shortcutInUse",
														"Already used by another app: {{keys}}",
														{ keys: result.failed.join(", ") },
													),
												);
										})
									}
								/>
							</SettingsRow>
						</div>
						<div className="settings-item">
							<SettingsRow
								title={tSettings("local.startStopShortcut", "Start / stop")}
								descriptionInline
								description={tSettings(
									"local.shortcutPrompt",
									"Press a modifier + key combination (e.g. Ctrl+Alt+R).",
								)}
							>
								<input
									readOnly
									value={globalShortcuts.toggleRecording}
									disabled={Boolean(busy) || !globalShortcuts.enabled}
									aria-label={tSettings(
										"local.startStopShortcutAria",
										"Global start stop shortcut",
									)}
									className="h-8 w-44 rounded-md border border-foreground/15 bg-background px-2 text-sm text-foreground"
									onKeyDown={(event) => {
										const accelerator = acceleratorFromEvent(event);
										if (!accelerator) return;
										event.preventDefault();
										void run("global-shortcuts", async () => {
											const result =
												await window.electronAPI.setGlobalShortcuts({
													toggleRecording: accelerator,
												});
											if (!result.success)
												throw Error(
													result.error ??
														tSettings(
															"local.saveShortcutError",
															"Could not save the shortcut",
														),
												);
											if (result.settings) setGlobalShortcuts(result.settings);
											if (result.failed?.length)
												toast.error(
													tSettings(
														"local.shortcutInUse",
														"Already used by another app: {{keys}}",
														{ keys: result.failed.join(", ") },
													),
												);
										});
									}}
								/>
							</SettingsRow>
						</div>
						<div className="settings-item">
							<SettingsRow
								title={tSettings("local.pauseResumeShortcut", "Pause / resume")}
								descriptionInline
								description={tSettings(
									"local.pauseResumeDesc",
									"Toggle pause while recording.",
								)}
							>
								<input
									readOnly
									value={globalShortcuts.pauseRecording}
									disabled={Boolean(busy) || !globalShortcuts.enabled}
									aria-label={tSettings(
										"local.pauseResumeShortcutAria",
										"Global pause resume shortcut",
									)}
									className="h-8 w-44 rounded-md border border-foreground/15 bg-background px-2 text-sm text-foreground"
									onKeyDown={(event) => {
										const accelerator = acceleratorFromEvent(event);
										if (!accelerator) return;
										event.preventDefault();
										void run("global-shortcuts", async () => {
											const result =
												await window.electronAPI.setGlobalShortcuts({
													pauseRecording: accelerator,
												});
											if (!result.success)
												throw Error(
													result.error ??
														tSettings(
															"local.saveShortcutError",
															"Could not save the shortcut",
														),
												);
											if (result.settings) setGlobalShortcuts(result.settings);
											if (result.failed?.length)
												toast.error(
													tSettings(
														"local.shortcutInUse",
														"Already used by another app: {{keys}}",
														{ keys: result.failed.join(", ") },
													),
												);
										});
									}}
								/>
							</SettingsRow>
							{status("global-shortcuts")}
						</div>
					</div>
				</SettingsCategory>
				<SettingsCategory category="recording">
					{captureSupported && (
						<div className="settings-group">
							<SettingsRow
								descriptionInline
								title={t(
									"settings.appPreferences.hideControls",
									"Hide recording controls from captured video",
								)}
								description={t(
									"settings.appPreferences.hideControlsDescription",
									"While recording, the controls stay visible on your desktop and are hidden from the video. They may also disappear from screen sharing and remote desktop apps.",
								)}
							>
								<Switch
									aria-label={t(
										"settings.appPreferences.hideControls",
										"Hide recording controls from captured video",
									)}
									checked={hideHud ?? true}
									disabled={Boolean(busy) || hideHud === undefined}
									onCheckedChange={(enabled) =>
										void run("hud", async () => {
											const result =
												await window.electronAPI.setHudOverlayCaptureProtection(
													enabled,
												);
											if (!result.success)
												throw Error(
													t(
														"settings.dashboard.captureProtectionFailed",
														"Could not update capture protection",
													),
												);
											setHideHud(result.enabled);
										})
									}
								/>
							</SettingsRow>
							{status("hud")}
						</div>
					)}
					{!captureSupported && status("hud")}
					{hideHud === undefined && feedback?.area === "hud" && feedback.error && (
						<Button
							size="sm"
							variant="secondary"
							onClick={() => {
								setFeedback(undefined);
								setReload((value) => value + 1);
							}}
						>
							{t("settings.application.retry", "Try again")}
						</Button>
					)}
					<div className="settings-group">
						<div className="settings-item">
							<SettingsRow
								title={tSettings("local.captureFps", "Capture frame rate")}
								descriptionInline
								description={tSettings(
									"local.captureFpsDesc",
									"30 fps produces smaller files and lower CPU load; 60 fps is smoother for motion.",
								)}
							>
								<select
									value={captureFps}
									disabled={Boolean(busy)}
									aria-label={tSettings("local.captureFps", "Capture frame rate")}
									className={selectClass}
									onChange={(event) => {
										const nextFps = Number(event.target.value) === 30 ? 30 : 60;
										setCaptureFps(nextFps);
										void run("local-recording", async () => {
											const result =
												await window.electronAPI.setRecordingPreferences({
													captureFps: nextFps,
												});
											if (!result.success)
												throw Error(
													tSettings(
														"local.captureFpsSaveError",
														"Could not save frame rate",
													),
												);
											toast.success(
												tSettings(
													"local.captureFpsUpdated",
													"Capture frame rate set to {{fps}} fps",
													{ fps: String(nextFps) },
												),
											);
										});
									}}
								>
									<option value={60}>60 fps</option>
									<option value={30}>30 fps</option>
								</select>
							</SettingsRow>
						</div>
						<div className="settings-item">
							<SettingsRow
								title={tSettings("local.previewProxy", "Smooth 4K editor preview")}
								descriptionInline
								description={tSettings(
									"local.previewProxyDesc",
									"Automatically caches a 1080p proxy for >1080p videos in the editor. Exports always use the full-resolution original.",
								)}
							>
								<Switch
									aria-label={tSettings(
										"local.previewProxy",
										"Smooth 4K editor preview",
									)}
									checked={previewProxyEnabled}
									disabled={Boolean(busy)}
									onCheckedChange={(enabled) => {
										setPreviewProxyEnabled(enabled);
										void run("local-recording", async () => {
											const result =
												await window.electronAPI.setRecordingPreferences({
													previewProxyEnabled: enabled,
												});
											if (!result.success)
												throw Error(
													tSettings(
														"local.previewProxySaveError",
														"Could not save preview proxy preference",
													),
												);
										});
									}}
								/>
							</SettingsRow>
						</div>
						<div className="settings-item">
							<SettingsRow
								title={tSettings("local.autoStop", "Stop recording automatically")}
								descriptionInline
								description={tSettings(
									"local.autoStopDesc",
									"Minutes (pauses do not count). Use 0 to record without a limit.",
								)}
							>
								<input
									type="number"
									min={0}
									max={600}
									value={autoStopMinutes}
									disabled={Boolean(busy)}
									aria-label={tSettings("local.autoStopAria", "Auto-stop minutes")}
									className={numberInputClass}
									onChange={(event) =>
										setAutoStopMinutes(
											Math.max(0, Number(event.target.value) || 0),
										)
									}
									onBlur={saveAutoStopMinutes}
									onKeyDown={(event) => {
										if (event.key === "Enter") event.currentTarget.blur();
									}}
								/>
							</SettingsRow>
						</div>
						<div className="settings-item">
							<SettingsRow
								title={tSettings("local.lowDisk", "Low disk warning")}
								descriptionInline
								description={tSettings(
									"local.lowDiskDesc",
									"Notify when the recordings drive has less than this many GB free. Use 0 to disable.",
								)}
							>
								<input
									type="number"
									min={0}
									max={100}
									value={lowDiskWarnGb}
									disabled={Boolean(busy)}
									aria-label={tSettings(
										"local.lowDiskAria",
										"Low disk warning GB",
									)}
									className={numberInputClass}
									onChange={(event) =>
										setLowDiskWarnGb(
											Math.max(0, Number(event.target.value) || 0),
										)
									}
									onBlur={saveLowDiskWarnGb}
									onKeyDown={(event) => {
										if (event.key === "Enter") event.currentTarget.blur();
									}}
								/>
							</SettingsRow>
							{status("local-recording")}
						</div>
					</div>
				</SettingsCategory>
				<SettingsCategory category="general">
					<header className="dashboard-settings-group dashboard-settings-subgroup">
						<h2>{t("settings.appPreferences.storage", "Storage")}</h2>
						<p>
							{t(
								"settings.appPreferences.folderScope",
								"Changing this location affects future recordings. Existing files stay in their current folders.",
							)}
						</p>
					</header>
					<div className="settings-group">
						<div className="settings-item">
							<SettingsRow
								title={t(
									"settings.dashboard.recordingsFolder",
									"Recordings folder",
								)}
								descriptionInline
								description={
									<span className="settings-folder-path">
										{folderErrors.recordings ? (
											<span role="alert">{folderErrors.recordings}</span>
										) : (
											recordings ||
											t(
												"settings.appPreferences.loadingFolder",
												"Loading folder location…",
											)
										)}
										{storage && (
											<span className="ml-2 text-muted-foreground">
												(
												{tSettings(
													"local.storageSummary",
													"{{size}} in {{count}} recording(s)",
													{
														size: formatBytes(storage.bytes),
														count: String(storage.recordings),
													},
												)}
												)
											</span>
										)}
									</span>
								}
								help={
									<>
										{t(
											"settings.appPreferences.folderScope",
											"Changing this location affects future recordings. Existing files stay in their current folders.",
										)}
									</>
								}
							>
								<div className="settings-actions">
									<Button
										variant="secondary"
										size="sm"
										disabled={!recordings || Boolean(busy)}
										onClick={() =>
											void run("recordings", () => openFolder("recordings"))
										}
									>
										{t("settings.appPreferences.openFolder", "Open folder")}
									</Button>
									<Button
										variant="secondary"
										size="sm"
										disabled={Boolean(busy)}
										onClick={() =>
											void run("recordings", async () => {
												const result =
													await window.electronAPI.chooseRecordingsDirectory();
												if (result.canceled) return;
												if (!result.success || !result.path)
													throw Error(
														t(
															"settings.dashboard.changeFolderFailed",
															"Could not change recordings folder",
														),
													);
												setRecordings(result.path);
												setFolderErrors((errors) => ({
													...errors,
													recordings: "",
												}));
												setFeedback({
													area: "recordings",
													message: t(
														"settings.appPreferences.folderSaved",
														"New recordings will use this folder. Existing recordings have not been moved.",
													),
												});
												await refreshStorageUsage();
											})
										}
									>
										{t("settings.dashboard.changeFolder", "Change folder")}
									</Button>
								</div>
							</SettingsRow>
							{status("recordings")}
						</div>
						<div className="settings-item">
							<SettingsRow
								title={tSettings(
									"local.deleteOldRecordings",
									"Delete old recordings",
								)}
								descriptionInline
								description={tSettings(
									"local.deleteOldRecordingsDesc",
									"Moves old videos and sidecars to the Recycle Bin. Anything from the last hour is kept.",
								)}
							>
								<div className="flex items-center gap-2">
									<select
										value={purgeDays}
										disabled={Boolean(busy)}
										aria-label={tSettings(
											"local.deleteOlderThanAria",
											"Delete recordings older than",
										)}
										className={selectClass}
										onChange={(event) =>
											setPurgeDays(Number(event.target.value))
										}
									>
										<option value={7}>
											{tSettings("local.days7", "7 days")}
										</option>
										<option value={30}>
											{tSettings("local.days30", "30 days")}
										</option>
										<option value={90}>
											{tSettings("local.days90", "90 days")}
										</option>
									</select>
									<Button
										variant="secondary"
										size="sm"
										disabled={Boolean(busy)}
										onClick={() => setPurgeConfirmOpen(true)}
									>
										{tSettings("local.delete", "Delete")}
									</Button>
								</div>
							</SettingsRow>
							{status("purge")}
						</div>
						<div className="settings-item">
							<SettingsRow
								title={t("settings.dashboard.projectsFolder", "Projects folder")}
								descriptionInline
								description={
									<span className="settings-folder-path">
										{folderErrors.projects ? (
											<span role="alert">{folderErrors.projects}</span>
										) : (
											directory ||
											t(
												"settings.appPreferences.loadingFolder",
												"Loading folder location…",
											)
										)}
									</span>
								}
								help={
									<>
										{t(
											"settings.dashboard.autosave",
											"Named projects save automatically.",
										)}
									</>
								}
							>
								<Button
									variant="secondary"
									size="sm"
									disabled={!directory || Boolean(busy)}
									onClick={() =>
										void run("projects", () => openFolder("projects"))
									}
								>
									{t("settings.appPreferences.openFolder", "Open folder")}
								</Button>
							</SettingsRow>
							{status("projects")}
						</div>
						<div className="settings-item">
							<SettingsRow
								title={tSettings(
									"local.openVideoOrProject",
									"Open video or project",
								)}
							>
								<Button
									variant="secondary"
									size="sm"
									disabled={Boolean(busy)}
									onClick={() => void run("import", onImportFile)}
								>
									{tSettings("local.openFile", "Open file")}
								</Button>
							</SettingsRow>
							{status("import")}
						</div>
					</div>
					{(folderErrors.recordings || folderErrors.projects) && (
						<Button
							size="sm"
							variant="secondary"
							onClick={() => setReload((value) => value + 1)}
						>
							{t("settings.application.retry", "Try again")}
						</Button>
					)}
				</SettingsCategory>
				<SettingsCategory category="general">
					<AppUpdateSettings />
				</SettingsCategory>
				<SettingsCategory category="developer">
					{import.meta.env.DEV && (
						<div className="settings-group">
							<SettingsRow
								title={t("settings.dashboard.previewUpdates", "Preview update UI")}
							>
								<Button
									variant="secondary"
									size="sm"
									disabled={Boolean(busy)}
									onClick={() =>
										void run("preview", async () => {
											await window.electronAPI.previewUpdateToast();
										})
									}
								>
									{t("settings.dashboard.preview", "Preview")}
								</Button>
							</SettingsRow>
							{status("preview")}
						</div>
					)}
				</SettingsCategory>
			</SettingsSections>

			<Dialog open={purgeConfirmOpen} onOpenChange={setPurgeConfirmOpen}>
				<DialogContent className="max-w-md">
					<DialogHeader>
						<DialogTitle>
							{tSettings(
								"local.purgeConfirmTitle",
								"Move old recordings to Recycle Bin?",
							)}
						</DialogTitle>
						<DialogDescription>
							{tSettings(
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
							{tSettings("local.cancel", "Cancel")}
						</Button>
						<Button type="button" onClick={executePurge} disabled={Boolean(busy)}>
							{tSettings("local.purgeConfirmAction", "Move to Recycle Bin")}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</section>
	);
}
