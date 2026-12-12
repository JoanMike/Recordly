// Keep unit tests deterministic regardless of the host OS display language
// (e.g. Windows in Spanish). Tests that cover locale negotiation stub `navigator`
// explicitly via `vi.stubGlobal("navigator", ...)`.
if (typeof globalThis.navigator !== "undefined") {
	Object.defineProperty(globalThis.navigator, "language", {
		value: "en-US",
		configurable: true,
	});
	Object.defineProperty(globalThis.navigator, "languages", {
		value: ["en-US"],
		configurable: true,
	});
}
