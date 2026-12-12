import { DESKTOP_WALLPAPER, getDesktopWallpaperPath } from "./desktopWallpaper";

export interface BuiltInWallpaper {
	id: string;
	label: string;
	relativePath: string;
	publicPath: string;
}

const IMAGE_FILE_PATTERN = /\.(avif|gif|jpe?g|png|svg|webp)$/i;
const VIDEO_FILE_PATTERN = /\.(avi|m4v|mkv|mov|mp4|webm)$/i;

export const BUILT_IN_WALLPAPERS: BuiltInWallpaper[] = [
	createWallpaperEntry("golden-gate-day-no-vignette.webp", "Golden Gate Day"),
	createWallpaperEntry("windows-11-bloom.webp", "Windows 11 Bloom"),
	createWallpaperEntry("tahoe-light.webp", "Tahoe Light"),
	createWallpaperEntry("tahoe-dark.webp", "Tahoe Dark"),
	createWallpaperEntry("macos-hello-black.webp", "macOS Hello Black"),
	createWallpaperEntry("ipad-17-dark.webp", "iPad 17 Dark"),
	createWallpaperEntry("recordly-hero.webp", "RecordlyBlue"),
	createWallpaperEntry("sequoia-blue.webp", "Sequoia Blue"),
	createWallpaperEntry("sequoia-blue-orange.webp", "Sequoia Blue Orange"),
	createWallpaperEntry("ventura.webp", "Ventura"),
	createWallpaperEntry("sonoma-clouds.webp", "Sonoma Clouds"),
	createWallpaperEntry("sonoma-light.webp", "Sonoma Light"),
	createWallpaperEntry("sonoma-dark.webp", "Sonoma Dark"),
	createWallpaperEntry("glassmorphism-4.webp", "Glassmorphism 4"),
	createWallpaperEntry("energy-19.webp", "Energy 19"),
	createWallpaperEntry("wallpaper3.webp", "Wallpaper 3"),
	createWallpaperEntry("wallpaper4.webp", "Wallpaper 4"),
	createWallpaperEntry("levels.webp", "Levels"),
	createWallpaperEntry("wallpaper10.webp", "Wallpaper 10"),
	createWallpaperEntry("ventura-dark.webp", "Ventura Dark"),
	createWallpaperEntry("sonoma-evening.webp", "Sonoma Evening"),
	createWallpaperEntry("sonoma-horizon.webp", "Sonoma Horizon"),
	createWallpaperEntry("energy-17.webp", "Energy 17"),
	createWallpaperEntry("wispysky.mp4", "Wispy Sky"),
];

export const WALLPAPER_PATHS = BUILT_IN_WALLPAPERS.map((wallpaper) => wallpaper.publicPath);
export const WALLPAPER_RELATIVE_PATHS = BUILT_IN_WALLPAPERS.map(
	(wallpaper) => wallpaper.relativePath,
);
export const DEFAULT_WALLPAPER_PATH = "/wallpapers/tahoe-light.webp";
export const DEFAULT_WALLPAPER_RELATIVE_PATH = "wallpapers/tahoe-light.webp";

function safeDecodeFileName(fileName: string) {
	try {
		return decodeURIComponent(fileName);
	} catch {
		return fileName;
	}
}

function getBundledWallpaperFileName(value: string) {
	if (!value.startsWith("/wallpapers/")) {
		return null;
	}

	const normalizedValue = value.split(/[?#]/)[0] ?? value;
	const fileName = normalizedValue.split("/").filter(Boolean).pop();
	return fileName ? safeDecodeFileName(fileName) : null;
}

export async function resolveAvailableWallpaperPath(wallpaper: string): Promise<string> {
	const bundledFileName = getBundledWallpaperFileName(wallpaper);
	if (
		!bundledFileName ||
		typeof window === "undefined" ||
		!window.electronAPI?.listAssetDirectory
	) {
		return wallpaper;
	}

	try {
		const result = await window.electronAPI.listAssetDirectory("wallpapers");
		if (!result.success || !result.files?.length) {
			return wallpaper;
		}

		if (result.files.includes(bundledFileName)) {
			return wallpaper;
		}
		// Migrate legacy .jpg/.jpeg/.png bundled wallpaper paths saved in older projects to .webp.
		if (/\.(jpe?g|png)$/i.test(bundledFileName)) {
			const webpFileName = bundledFileName.replace(/\.(jpe?g|png)$/i, ".webp");
			if (result.files.includes(webpFileName)) {
				return `/wallpapers/${encodeURIComponent(webpFileName)}`;
			}
		}
		return DEFAULT_WALLPAPER_PATH;
	} catch {
		return wallpaper;
	}
}

export function isVideoWallpaperSource(value: string): boolean {
	if (!value) {
		return false;
	}

	const normalizedValue = value.split("?")[0]?.toLowerCase() ?? value.toLowerCase();
	return VIDEO_FILE_PATTERN.test(normalizedValue);
}

function toWallpaperId(fileName: string) {
	return fileName
		.replace(/\.[^.]+$/, "")
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
}

function toWallpaperLabel(fileName: string) {
	const baseName = fileName.replace(/\.[^.]+$/, "").trim();
	if (!baseName) {
		return "Wallpaper";
	}

	return baseName
		.replace(/[_-]+/g, " ")
		.replace(/\s+/g, " ")
		.replace(/\b\w/g, (match) => match.toUpperCase());
}

function createWallpaperEntry(
	fileName: string,
	label = toWallpaperLabel(fileName),
): BuiltInWallpaper {
	const encodedFileName = encodeURIComponent(fileName);
	return {
		id: toWallpaperId(fileName) || `wallpaper-${encodedFileName.toLowerCase()}`,
		label,
		relativePath: `wallpapers/${fileName}`,
		publicPath: `/wallpapers/${encodedFileName}`,
	};
}

async function getAvailableBuiltInWallpapers(): Promise<BuiltInWallpaper[]> {
	const fallbackWallpapers = BUILT_IN_WALLPAPERS;

	if (typeof window === "undefined" || !window.electronAPI?.listAssetDirectory) {
		return fallbackWallpapers;
	}

	try {
		const result = await window.electronAPI.listAssetDirectory("wallpapers");
		if (!result.success || !result.files?.length) {
			return fallbackWallpapers;
		}

		const discoveredFiles = new Set(
			result.files.filter(
				(fileName) =>
					IMAGE_FILE_PATTERN.test(fileName) || VIDEO_FILE_PATTERN.test(fileName),
			),
		);

		if (discoveredFiles.size === 0) {
			return fallbackWallpapers;
		}

		const curatedWallpapers = fallbackWallpapers.filter((wallpaper) =>
			discoveredFiles.has(wallpaper.relativePath.replace(/^wallpapers\//, "")),
		);

		return curatedWallpapers.length > 0 ? curatedWallpapers : fallbackWallpapers;
	} catch {
		return fallbackWallpapers;
	}
}

export async function getAvailableWallpapers(): Promise<BuiltInWallpaper[]> {
	const [wallpapers, desktopPath] = await Promise.all([
		getAvailableBuiltInWallpapers(),
		getDesktopWallpaperPath(),
	]);
	return desktopPath
		? [
				{
					id: DESKTOP_WALLPAPER,
					label: "Desktop wallpaper",
					relativePath: desktopPath,
					publicPath: desktopPath,
				},
				...wallpapers,
			]
		: wallpapers;
}
