import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { settingsPath } from "../../shared/settings.ts";
import { LANGUAGE_EVENT, LANGUAGES, isLanguage, setLanguage } from "../../shared/language.ts";
import type { Language } from "../../shared/language.ts";
import { escapeLine } from "../../shared/text.ts";
import { saveLanguage, readLanguage } from "./setting.ts";
import { languageInstruction } from "./replies.ts";
import { systemLanguage } from "./system.ts";
import { NAMES, texts } from "./texts.ts";

// Un cambio que no se pudo guardar: vale hasta cerrar qode, también tras /new
// o /reload, que vuelven a ejecutar la extensión.
let unsaved: Language | undefined;

// El idioma de qode, con /language. Debe ser la primera extensión: las demás
// registran sus comandos ya en el idioma que se fija aquí.
export function language(pi: ExtensionAPI) {
    const path = settingsPath();
    let picked = unsaved ?? readLanguage(path);
    setLanguage(picked ?? systemLanguage(process.env));

    // Solo si el usuario lo eligió: el del sistema no dice en qué idioma
    // quiere hablar con el modelo.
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
                // Ya completo no se sugiere: Enter aceptaría la sugerencia en
                // vez de ejecutar el comando.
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
        // Pi copia la descripción al registrar un comando: cada extensión
        // registra otra vez los suyos y después Pi rehace la lista.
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
