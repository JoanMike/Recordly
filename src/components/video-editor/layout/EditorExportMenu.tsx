import "./EditorExportMenu.css";
import { Export } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { type RefObject, useCallback, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { useI18n } from "@/contexts/I18nContext";
import { captureProjectThumbnailCanvas } from "@/lib/projectThumbnailCanvas";
import { ExportSettingsMenu } from "../ExportSettingsMenu";
import type { useExportDimensions } from "../export/useExportDimensions";
import type { useExportSession } from "../export/useExportSession";
import type { useExportSettings } from "../export/useExportSettings";
import type { useExportStatusViewModel } from "../export/useExportStatusViewModel";
import type { VideoPlaybackRef } from "../VideoPlayback";
import { EditorExportCard } from "./EditorExportCard";

type Props = {
	projectRevision?: string;
	projectPath?: string | null;
	projectSourcePath?: string | null;
	openedSavedProject?: boolean;
	t: ReturnType<typeof useI18n>["t"];
	videoPlaybackRef?: RefObject<VideoPlaybackRef | null>;
	exportSettings: ReturnType<typeof useExportSettings>;
	exportSession: ReturnType<typeof useExportSession>;
	exportDimensions: ReturnType<typeof useExportDimensions>;
	exportStatus: ReturnType<typeof useExportStatusViewModel>;
	hasCaptionsForSidecar: boolean;
	nvidiaCudaExportAvailable: boolean;
	experimentalNvidiaCudaExport: boolean;
	setExperimentalNvidiaCudaExport: (enabled: boolean) => void;
	handleOpenExportDropdown: () => void;
	handleExportDropdownClose: () => void;
	handleCancelExport: () => void;
	handleRetrySaveExport: () => void;
	handleStartExportFromDropdown: () => void;
	revealExportedFile: () => void;
	onRecordNew?: () => void;
	projectTitle: string;
	prepareExportForShare: () => Promise<string | undefined>;
	onRequestShareSignIn: () => void;
	shareRequestNonce: number;
	authToken?: string;
	accountId?: string;
};

export function EditorExportMenu(props: Props) {
	const [thumbnail, setThumbnail] = useState<string>();
	const { videoPlaybackRef } = props;
	const {
		isExporting,
		exportError,
		showExportDropdown,
		setShowExportDropdown,
		exportedFilePath,
		hasPendingExportSave,
	} = props.exportSession;
	const captureThumbnail = useCallback(() => {
		const preview = videoPlaybackRef?.current;
		const app = preview?.app;
		try {
			const canvas = app?.canvas;
			if (
				app &&
				preview?.composedFrame &&
				canvas instanceof HTMLCanvasElement &&
				canvas.width &&
				canvas.height
			) {
				app.render();
				setThumbnail(captureProjectThumbnailCanvas(canvas, canvas.width, canvas.height));
				return;
			}
		} catch {
			// The export can proceed with the format icon when the preview cannot be captured.
		}
		setThumbnail(undefined);
	}, [videoPlaybackRef]);
	const showLocalExportCard = isExporting || Boolean(exportError || exportedFilePath);
	const exportMenuOpen = showExportDropdown && !showLocalExportCard;
	const reducedMotion = useReducedMotion();
	const contentRef = useRef<HTMLDivElement>(null);
	const [contentHeight, setContentHeight] = useState<number>();
	useLayoutEffect(() => {
		if (!exportMenuOpen) return;
		const content = contentRef.current;
		if (!content) return;
		const measure = () => setContentHeight(content.offsetHeight);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(content);
		return () => observer.disconnect();
	}, [exportMenuOpen]);

	const {
		t,
		exportSettings,
		exportSession,
		exportDimensions,
		exportStatus,
		hasCaptionsForSidecar,
		nvidiaCudaExportAvailable,
		experimentalNvidiaCudaExport,
		setExperimentalNvidiaCudaExport,
		handleOpenExportDropdown,
		handleExportDropdownClose,
		handleCancelExport,
		handleRetrySaveExport,
		handleStartExportFromDropdown,
		revealExportedFile,
	} = props;
	const {
		exportQuality,
		setExportQuality,
		exportEncodingMode,
		setExportEncodingMode,
		exportPipelineModel,
		mp4FrameRate,
		setMp4FrameRate,
		exportFormat,
		setExportFormat,
		gifFrameRate,
		setGifFrameRate,
		gifOptimizeSize,
		setGifOptimizeSize,
		gifLoop,
		setGifLoop,
		gifSizePreset,
		setGifSizePreset,
		includeCaptionSidecar,
		setIncludeCaptionSidecar,
	} = exportSettings;
	const { mp4OutputDimensions } = exportDimensions;
	const exportLabel = t("settings.export.title", "Export");

	return (
		<>
			<Popover
				open={exportMenuOpen}
				onOpenChange={(open) => {
					if (isExporting) return;
					if (open) handleOpenExportDropdown();
					else setShowExportDropdown(false);
				}}
				modal={true}
			>
				<PopoverTrigger asChild>
					<Button
						type="button"
						disabled={isExporting || hasPendingExportSave}
						className="inline-flex h-9 min-w-[104px] items-center justify-center gap-2 px-4.5"
					>
						<Export className="h-4 w-4" />
						<span className="text-sm font-semibold tracking-tight">{exportLabel}</span>
					</Button>
				</PopoverTrigger>
				<PopoverContent
					aria-label={exportLabel}
					align="end"
					sideOffset={10}
					className="publish-menu w-[360px] max-h-[inherit] overflow-hidden p-0"
				>
					<motion.div
						initial={false}
						animate={{ height: contentHeight ?? "auto" }}
						transition={{ duration: reducedMotion ? 0 : 0.22, ease: "easeInOut" }}
						className="max-h-[inherit] overflow-hidden"
					>
						<div
							ref={contentRef}
							className="publish-menu-scroll max-h-[inherit] overflow-y-auto"
						>
							<div className="p-5 pb-3">
								<h2 className="text-sm font-semibold">{exportLabel}</h2>
							</div>
							<ExportSettingsMenu
								advancedExportSettings={exportSettings.advancedExportSettings}
								onAdvancedExportSettingsChange={
									exportSettings.setAdvancedExportSettings
								}
								customExportResolution={exportSettings.customExportResolution}
								onCustomExportResolutionChange={
									exportSettings.setCustomExportResolution
								}
								mp4SizeEstimate={exportSession.mp4SizeEstimate}
								exportFormat={exportFormat}
								onExportFormatChange={setExportFormat}
								exportEncodingMode={exportEncodingMode}
								onExportEncodingModeChange={setExportEncodingMode}
								mp4FrameRate={mp4FrameRate}
								onMp4FrameRateChange={setMp4FrameRate}
								exportPipelineModel={exportPipelineModel}
								experimentalNvidiaCudaExport={
									experimentalNvidiaCudaExport && nvidiaCudaExportAvailable
								}
								onExperimentalNvidiaCudaExportChange={
									setExperimentalNvidiaCudaExport
								}
								nvidiaCudaExportAvailable={nvidiaCudaExportAvailable}
								exportQuality={exportQuality}
								onExportQualityChange={setExportQuality}
								gifFrameRate={gifFrameRate}
								onGifFrameRateChange={setGifFrameRate}
								gifSizeEstimate={exportSession.gifSizeEstimate}
								gifOptimizeSize={gifOptimizeSize}
								onGifOptimizeSizeChange={setGifOptimizeSize}
								gifLoop={gifLoop}
								onGifLoopChange={setGifLoop}
								gifSizePreset={gifSizePreset}
								onGifSizePresetChange={setGifSizePreset}
								showCaptionSidecarOption={
									hasCaptionsForSidecar && exportFormat === "mp4"
								}
								includeCaptionSidecar={includeCaptionSidecar}
								onIncludeCaptionSidecarChange={setIncludeCaptionSidecar}
								mp4OutputDimensions={mp4OutputDimensions}
								onExport={() => {
									captureThumbnail();
									handleStartExportFromDropdown();
								}}
								hideHeading
								className="rounded-none bg-transparent px-5 pt-0 shadow-none"
							/>
						</div>
					</motion.div>
				</PopoverContent>
			</Popover>
			{showLocalExportCard && (
				<EditorExportCard
					t={t}
					session={exportSession}
					status={exportStatus}
					format={exportFormat}
					projectTitle={props.projectTitle}
					thumbnail={thumbnail}
					onCancel={handleCancelExport}
					onDismiss={handleExportDropdownClose}
					onRetrySave={handleRetrySaveExport}
					onRevealFile={revealExportedFile}
					onRecordNew={props.onRecordNew}
				/>
			)}
		</>
	);
}
