import { describe, expect, it, vi } from "vitest";
import { deleteLibraryProjectsWithMedia } from "./deleteLibraryProjects";

describe("deleteLibraryProjectsWithMedia (local-only)", () => {
	it("deletes local projects with includeSources enabled", async () => {
		const removeLocal = vi.fn(async (paths: string[]) => paths);
		const result = await deleteLibraryProjectsWithMedia({
			paths: ["a.recordly", "b.recordly"],
			allProjectPaths: ["a.recordly", "b.recordly", "c.recordly"],
			removeLocal,
		});
		expect(result).toEqual({ deleted: ["a.recordly", "b.recordly"], errors: [] });
		expect(removeLocal).toHaveBeenCalledWith(["a.recordly", "b.recordly"], {
			includeSources: true,
		});
	});

	it("returns empty without calling removeLocal when no paths are passed", async () => {
		const removeLocal = vi.fn(async () => []);
		const result = await deleteLibraryProjectsWithMedia({
			paths: [],
			allProjectPaths: [],
			removeLocal,
		});
		expect(result).toEqual({ deleted: [], errors: [] });
		expect(removeLocal).not.toHaveBeenCalled();
	});
});
