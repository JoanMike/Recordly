import { toast } from "@/components/ui/toast";

export const RECORDLY_ISSUES_URL = "https://github.com/JoanMike/Recordly/issues";
export const RECORDLY_DISCORD_URL = "https://github.com/JoanMike/Recordly";

export async function openExternalLink(url: string, errorMessage?: string) {
	try {
		const result = await window.electronAPI?.openExternalUrl?.(url);
		if (result && "success" in result && !result.success && errorMessage) {
			toast.error(errorMessage);
		}
	} catch {
		if (errorMessage) toast.error(errorMessage);
	}
}

export function DiscordIcon({ className }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 24 24"
			fill="currentColor"
			aria-hidden="true"
			className={className}
		>
			<path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56v-2.01c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11.02 11.02 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.08 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.06.78 2.14v3.18c0 .31.21.68.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
		</svg>
	);
}
