import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { settingsPath } from "../../shared/settings.ts";
import { LANGUAGE_EVENT, LANGUAGES, isLanguage, setLanguage } from "../../shared/language.ts";
import type { Language } from "../../shared/language.ts";
import { escapeLine } from "../../shared/text.ts";
import { saveLanguage, readLanguage } from "./setting.ts";
import { languageInstruction } from "./replies.ts";
import { systemLanguage } from "./system.ts";
import { NAMES, texts } from "./texts.ts";

// A change that could not be saved: it holds until qode is closed, also after /new or /reload,
// which run the extension again.
let unsaved: Language | undefined;

// qode's language, with /language. It must be the first extension: the others register their
// commands already in the language set here.
export function language(pi: ExtensionAPI) {
    const path = settingsPath();
    let picked = unsaved ?? readLanguage(path);
    setLanguage(picked ?? systemLanguage(process.env));

    // Only if the user chose it: the system's does not say in which language they want to talk
    // to the model.
    pi.on("before_agent_start", (event) => {
        if (picked) {
            event.systemPromptOptions.sections["reply_language"] = languageInstruction(picked);
        }
    });

    function register() {
        pi.registerCommand("language", {
            description: texts().description,
            getArgumentCompletions: (prefix) => {
                const written = prefix.trim();
                // Once complete it is not suggested: Enter would accept the suggestion instead
                // of running the command.
                const options = LANGUAGES.filter(
                    (id) => id.startsWith(written) && id !== written,
                ).map((id) => ({ value: id, label: id, description: NAMES[id] }));
                return options.length > 0 ? options : null;
            },
            handler: async (args, ctx) => {
                const value = args.trim().toLowerCase() || (await askQuestion(ctx));
                if (isLanguage(value)) {
                    change(value, ctx);
                } else if (value) {
                    ctx.ui.notify(
                        texts().unknown(escapeLine(value), LANGUAGES.join(", ")),
                        "error",
                    );
                }
            },
        });
    }

    async function askQuestion(ctx: ExtensionCommandContext) {
        const reply = await ctx.ui.select(
            texts().title,
            LANGUAGES.map((id) => NAMES[id]),
        );
        return LANGUAGES.find((id) => NAMES[id] === reply);
    }

    function change(added: Language, ctx: ExtensionCommandContext) {
        picked = added;
        setLanguage(added);
        // Pi copies the description when registering a command: each extension registers its
        // own again and then pi rebuilds the list.
        pi.events.emit(LANGUAGE_EVENT, added);
        ctx.ui.addAutocompleteProvider((current) => current);
        try {
            saveLanguage(path, added);
            unsaved = undefined;
            ctx.ui.notify(texts().wasChanged, "info");
        } catch (error) {
            unsaved = added;
            const reason = error instanceof Error ? error.message : String(error);
            ctx.ui.notify(texts().unsaved(escapeLine(reason)), "warning");
        }
    }

    register();
    pi.events.on(LANGUAGE_EVENT, register);
}
