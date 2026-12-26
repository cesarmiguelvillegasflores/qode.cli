import type {
    ExtensionAPI,
    ExtensionCommandContext,
    Theme,
} from "@earendil-works/pi-coding-agent";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import {
    SYSTEM,
    THEMES,
    sortThemes,
    titleOf,
} from "./catalog.ts";
import {
    RESTORE_COLORS,
    colorChange,
    readColors,
    canChangeColors,
} from "./colors.ts";
import type { AppliedColors } from "./colors.ts";
import { createSelector } from "./selector.ts";
import { texts } from "./texts.ts";

export { argumentsWithThemes } from "./arguments.ts";

// Temas de qode: Pi los carga desde `paletas/` con los argumentos que añade
// `argumentosConTemas()`, y aparecen en /settings; /theme los muestra con
// vista previa. Con uno de ellos activo, la terminal toma su texto y su fondo
// (colores.ts).
export function themes(pi: ExtensionAPI) {
    const colors = readColors();
    let placedItems: AppliedColors;
    let write: ((data: string) => void) | undefined;
    // Mientras /theme está abierto: su vista previa no sigue a la terminal.
    let choosing = false;
    let review = () => {};
    let availableOnes = [SYSTEM, ...THEMES.map(({ name }) => name)];

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        availableOnes = sortThemes(ctx.ui.getAllThemes().map(({ name }) => name));

        // Pi no avisa de los cambios de tema (/settings, vistas previas): un
        // overlay sin foco y sin líneas lo comprueba al dibujar, cuando cambia
        // el tema o Pi invalida la pantalla (también al guardar un ajuste).
        void ctx.ui.custom<void>(
            (tui) => {
                let seen: Theme | undefined;
                let pending = true;
                write = (data) => tui.terminal.write(data);
                review = () => {
                    pending = true;
                    tui.requestRender();
                };
                return {
                    render() {
                        const theme = ctx.ui.theme;
                        if (theme === seen && !pending) {
                            return [];
                        }
                        seen = theme;
                        pending = false;
                        const isActive = canChangeColors(pi.getSettings().theme, choosing)
                            ? theme.name
                            : undefined;
                        const change = colorChange(placedItems, isActive, colors);
                        if (change) {
                            placedItems = change.placedItems;
                            tui.terminal.write(change.sequence);
                        }
                        return [];
                    },
                    invalidate: () => {
                        pending = true;
                    },
                };
            },
            {
                overlay: true,
                overlayOptions: { anchor: "top-left", width: 1, nonCapturing: true },
            },
        );
    });

    pi.on("session_shutdown", (event) => {
        // En /new, /resume, /fork y /reload los colores se quedan: la sesión
        // siguiente los vuelve a comprobar.
        if (event.reason === "quit" && placedItems && write) {
            write(RESTORE_COLORS);
            placedItems = undefined;
        }
    });

    function register() {
        pi.registerCommand("theme", {
            description: texts().description,
            getArgumentCompletions: (prefix) => {
                const options = availableOnes
                    .filter((name) => name.startsWith(prefix.trim()))
                    .map((name) => ({ value: name, label: name, description: titleOf(name) }));
                return options.length > 0 ? options : null;
            },
            handler: async (args, ctx) => {
                if (ctx.mode !== "tui") {
                    ctx.ui.notify(texts().interactiveOnly, "error");
                    return;
                }
                choosing = true;
                try {
                    const name = args.trim() || (await choose(ctx));
                    if (!name) {
                        return;
                    }
                    const result = ctx.ui.setTheme(name);
                    if (!result.success) {
                        ctx.ui.notify(texts().notApplied(name, result.error ?? texts().unknown), "error");
                    }
                } finally {
                    // El tema ya está guardado o repuesto: los colores siguen al ajuste.
                    choosing = false;
                    review();
                }
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);

    // Abre la lista con vista previa. Al cancelar, vuelve al tema de antes.
    async function choose(ctx: ExtensionCommandContext): Promise<string | undefined> {
        const setting = pi.getSettings().theme ?? SYSTEM;
        const original = ctx.ui.theme;
        const names = sortThemes(ctx.ui.getAllThemes().map(({ name }) => name));
        const picked = await ctx.ui.custom<string | undefined>((_tui, _theme, _keys, terminate) =>
            createSelector(
                names.map((name) => ({ value: name, label: titleOf(name) })),
                original.name ?? setting,
                () => ctx.ui.theme,
                (name) => {
                    const theme = ctx.ui.getTheme(name);
                    if (theme) {
                        ctx.ui.setTheme(theme);
                    }
                },
                terminate,
            ),
        );
        if (!picked) {
            // Un par claro/oscuro no es un nombre de tema: se repone la instancia.
            ctx.ui.setTheme(setting.includes("/") ? original : setting);
        }
        return picked;
    }
}
