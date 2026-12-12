import { start } from "workflow/api";

import type { StartExtraction } from "../capture/capture-drafts";
import { captureExtractionWorkflow } from "./capture-extraction";

/** Starts one durable extraction run for a Capture draft attempt. */
export const startCaptureExtraction: StartExtraction = async (draftId, attempt) => {
  await start(captureExtractionWorkflow, [draftId, attempt]);
};
