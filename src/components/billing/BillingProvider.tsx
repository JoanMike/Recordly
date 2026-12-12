import { createContext, type ReactNode, useContext } from "react";
import type { CloudBillingInterval } from "@/types/cloudBilling";

export type UpgradeReason = "share" | "commercial" | "general";

interface BillingContextValue {
	officialRelease: boolean;
	status: { billing: { plan: "free" | "pro" } } | null;
	catalog: null;
	previewCatalog: null;
	catalogLoading: boolean;
	fallbackUsage: null;
	usagePreview: null;
	loading: boolean;
	error: string | null;
	needsSignIn: boolean;
	user: null;
	refresh: () => Promise<void>;
	refreshAfterSignIn: () => void;
	openPricing: (reason?: UpgradeReason) => void;
	pricingOpen: boolean;
	pricingReason: UpgradeReason;
	setPricingOpen: (open: boolean) => void;
	billingInterval: CloudBillingInterval;
	setBillingInterval: (interval: CloudBillingInterval) => void;
	busy: "checkout" | "portal" | null;
	startBilling: (action: "checkout" | "portal", interval?: CloudBillingInterval) => Promise<void>;
	awaitingCheckout: boolean;
	pendingCheckoutInterval: CloudBillingInterval | null;
}

const noopAsync = async () => undefined;
const noop = () => undefined;

const LOCAL_BILLING_VALUE: BillingContextValue = {
	officialRelease: false,
	status: null,
	catalog: null,
	previewCatalog: null,
	catalogLoading: false,
	fallbackUsage: null,
	usagePreview: null,
	loading: false,
	error: null,
	needsSignIn: false,
	user: null,
	refresh: noopAsync,
	refreshAfterSignIn: noop,
	openPricing: noop,
	pricingOpen: false,
	pricingReason: "general",
	setPricingOpen: noop,
	billingInterval: "monthly",
	setBillingInterval: noop,
	busy: null,
	startBilling: noopAsync,
	awaitingCheckout: false,
	pendingCheckoutInterval: null,
};

const BillingContext = createContext<BillingContextValue | null>(null);

/** Local-only fork: all features are unlocked without subscriptions or paywalls. */
export function BillingProvider({ children }: { children: ReactNode }) {
	return <BillingContext.Provider value={LOCAL_BILLING_VALUE}>{children}</BillingContext.Provider>;
}

export function BillingSessionProvider({ children }: { children: ReactNode }) {
	return <BillingContext.Provider value={LOCAL_BILLING_VALUE}>{children}</BillingContext.Provider>;
}

export function useOptionalBilling(): BillingContextValue | null {
	return useContext(BillingContext);
}

export function useBilling(): BillingContextValue {
	return useContext(BillingContext) ?? LOCAL_BILLING_VALUE;
}
