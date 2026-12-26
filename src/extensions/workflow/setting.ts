import type { Language } from "../../shared/language.ts";
import { saveSetting, readSetting } from "../../shared/settings.ts";

const KEY = "workflow";
// "en" writes the task documents in English, which costs fewer tokens; otherwise in qode's
// language.
const DOCUMENTS = "documents";

// On unless the user turns it off.
export function workflowEnabled(path: string) {
    return readSetting(path, KEY) !== false;
}

export function saveWorkflow(path: string, isActive: boolean) {
    saveSetting(path, KEY, isActive);
}

export function documentsInEnglish(path: string) {
    return readSetting(path, DOCUMENTS) === "en";
}

export function saveDocumentsInEnglish(path: string, inEnglish: boolean) {
    saveSetting(path, DOCUMENTS, inEnglish ? "en" : "auto");
}

export function documentLanguage(path: string, language: Language): Language {
    return documentsInEnglish(path) ? "en" : language;
}
