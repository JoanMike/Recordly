import { useCallback } from "react";
import type { UpgradeReason } from "./BillingProvider";

export function isKnownFreePlan(): boolean {
	return false;
}

export function useUpgradeHeading(_reason: UpgradeReason | null, fallback: string) {
	return fallback;
}

export function useExportUpgradePrompt() {
	const noop = useCallback(() => undefined, []);
	return { scheduleExportUpgradePrompt: noop, cancelExportUpgradePrompt: noop };
}
