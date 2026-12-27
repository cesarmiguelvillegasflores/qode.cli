import type { Language } from "../../shared/language.ts";
import { saveSetting, readSetting } from "../../shared/settings.ts";

const KEY = "workflow";
// "en" writes the task documents in English, which costs fewer tokens; otherwise in qode's
// language.
const DOCUMENTS = "documents";
// The projects where the user chose to stay on their main branch.
const NO_DEV = "noDev";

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

function withoutDev(path: string) {
    const saved = readSetting(path, NO_DEV);
    return Array.isArray(saved) ? saved.filter((project) => typeof project === "string") : [];
}

export function devDeclined(path: string, project: string) {
    return withoutDev(path).includes(project);
}

export function declineDev(path: string, project: string) {
    saveSetting(path, NO_DEV, [...withoutDev(path), project]);
}
