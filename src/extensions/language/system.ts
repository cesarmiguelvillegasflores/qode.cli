import type { Language } from "../../shared/language.ts";

// The language of system messages, in POSIX order of priority. Without those variables
// (Windows), the one Node detects.
export function systemLanguage(
    environment: Readonly<Record<string, string | undefined>>,
    detected = Intl.DateTimeFormat().resolvedOptions().locale,
): Language {
    const value = environment["LC_ALL"] || environment["LC_MESSAGES"] || environment["LANG"] || detected;
    return /^es(?![a-z])/i.test(value) ? "es" : "en";
}
