/** Local-only fork: delete local projects and their unreferenced source media. */
export async function deleteLibraryProjectsWithMedia({
	paths,
	removeLocal,
}: {
	paths: string[];
	allProjectPaths: string[];
	accountId?: string;
	token?: string;
	removeLocal: (paths: string[], options: { includeSources: boolean }) => Promise<string[]>;
}) {
	const deleted = paths.length ? await removeLocal(paths, { includeSources: true }) : [];
	return { deleted, errors: [] as string[] };
}
