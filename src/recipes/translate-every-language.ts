import type { AppLanguage } from "./languages";

/** What one translation into one language reports back to the loop. */
export type LanguageOutcome = {
  /** The model found that the stored Recipe language was wrong, and it was corrected. */
  languageCorrected: boolean;
};

/**
 * Runs `translateInto` for every language, one after the other: the first
 * call detects an unknown Recipe language, so the Recipe's own language
 * then costs no call. A corrected Recipe language starts one second pass,
 * because the wrong language was skipped before; languages that are done
 * already cost nothing there.
 *
 * Pure, so the durable workflow and `npm run recipes:translate` share it.
 */
export async function translateEveryLanguage(
  languages: readonly AppLanguage[],
  translateInto: (language: AppLanguage) => Promise<LanguageOutcome>,
): Promise<void> {
  for (let pass = 0; pass < 2; pass += 1) {
    let corrected = false;

    for (const language of languages) {
      corrected = (await translateInto(language)).languageCorrected || corrected;
    }

    if (!corrected) {
      return;
    }
  }
}
