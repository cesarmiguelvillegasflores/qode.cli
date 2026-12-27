import type { Language } from "../../shared/language.ts";

const NAMES: Record<Language, string> = { en: "English", es: "Spanish" };

// What the model is told. It is in English, like the rest of pi's prompt.
export function languageInstruction(language: Language) {
    return (
        `Reply to the user in ${NAMES[language]}, unless they ask for another language. ` +
        "This only applies to what you say to the user: code, comments, file contents and " +
        "commit messages follow the conventions of the project."
    );
}
