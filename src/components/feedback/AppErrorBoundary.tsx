import { Component, type ErrorInfo, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { translate } from "@/i18n/runtime";

/** Local-only crash boundary so unexpected React errors can be copied or recovered. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
	state: { error: Error | null } = { error: null };
	static getDerivedStateFromError(error: Error) {
		return { error };
	}
	componentDidCatch(error: Error, info: ErrorInfo) {
		console.error("[Recordly Local] View failed:", error, info.componentStack ?? "");
	}
	render() {
		if (!this.state.error) return this.props.children;
		const details = this.state.error.message || "Unexpected application error";
		return <CrashFallback key={details} error={details} />;
	}
}

function CrashFallback({ error }: { error: string }) {
	const [copied, setCopied] = useState(false);
	const detailsLabel = translate("support.diagnostics", "Technical details");

	return (
		<main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
			<div className="w-full max-w-lg rounded-2xl border border-border bg-surface p-8">
				<h1 className="text-xl font-semibold">Recordly Local ran into a problem</h1>
				<p className="my-4 text-sm text-muted-foreground">
					Copy the error details if needed, then reload Recordly Local to continue.
				</p>
				<div className="flex flex-wrap gap-2">
					<Button
						variant="outline"
						onClick={() => {
							void navigator.clipboard
								?.writeText(error)
								.then(() => setCopied(true))
								.catch(() => undefined);
						}}
					>
						{copied ? "Copied" : "Copy error"}
					</Button>
					<Button variant="secondary" onClick={() => window.location.reload()}>
						Reopen Recordly Local
					</Button>
				</div>
				<details className="mt-4 text-xs text-muted-foreground">
					<summary className="cursor-pointer">{detailsLabel}</summary>
					<p className="mt-2 select-text break-words whitespace-pre-wrap">{error}</p>
				</details>
			</div>
		</main>
	);
}
