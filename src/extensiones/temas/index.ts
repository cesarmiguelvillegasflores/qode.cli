import type {
    ExtensionAPI,
    ExtensionCommandContext,
} from "@earendil-works/pi-coding-agent";
import {
    SISTEMA,
    TEMAS,
    ordenarTemas,
    tituloDe,
} from "./catalogo.ts";
import { RESTAURAR_FONDO, cambioDeFondo, leerFondos } from "./fondo.ts";
import type { FondoPuesto } from "./fondo.ts";
import { crearSelector } from "./selector.ts";

export { argumentosConTemas } from "./argumentos.ts";

// Temas de qode: Pi los carga desde `paletas/` con los argumentos que añade
// `argumentosConTemas()`, y aparecen en /settings; /theme los muestra con
// vista previa. Con uno de ellos activo, la terminal toma su fondo (fondo.ts).
export function temas(pi: ExtensionAPI) {
    const fondos = leerFondos();
    let puesto: FondoPuesto;
    let escribir: ((datos: string) => void) | undefined;
    let disponibles = [SISTEMA, ...TEMAS.map(({ nombre }) => nombre)];

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        disponibles = ordenarTemas(ctx.ui.getAllThemes().map(({ name }) => name));

        // Pi no avisa de los cambios de tema (/settings, vistas previas): un
        // overlay sin foco y sin líneas mira en cada fotograma cuál está activo.
        void ctx.ui.custom<void>(
            (tui) => {
                escribir = (datos) => tui.terminal.write(datos);
                return {
                    render() {
                        const cambio = cambioDeFondo(puesto, ctx.ui.theme.name, fondos);
                        if (cambio) {
                            puesto = cambio.puesto;
                            tui.terminal.write(cambio.secuencia);
                        }
                        return [];
                    },
                    invalidate() {},
                };
            },
            {
                overlay: true,
                overlayOptions: { anchor: "top-left", width: 1, nonCapturing: true },
            },
        );
    });

    pi.on("session_shutdown", (evento) => {
        // En /new, /resume, /fork y /reload el fondo se queda: la sesión
        // siguiente lo vuelve a comprobar.
        if (evento.reason === "quit" && puesto && escribir) {
            escribir(RESTAURAR_FONDO);
            puesto = undefined;
        }
    });

    pi.registerCommand("theme", {
        description: "Choose the color theme",
        getArgumentCompletions: (prefijo) => {
            const opciones = disponibles
                .filter((nombre) => nombre.startsWith(prefijo.trim()))
                .map((nombre) => ({ value: nombre, label: nombre, description: tituloDe(nombre) }));
            return opciones.length > 0 ? opciones : null;
        },
        handler: async (argumentos, ctx) => {
            if (ctx.mode !== "tui") {
                ctx.ui.notify("/theme requires interactive mode", "error");
                return;
            }
            const nombre = argumentos.trim() || (await elegir(ctx));
            if (!nombre) {
                return;
            }
            const resultado = ctx.ui.setTheme(nombre);
            if (!resultado.success) {
                ctx.ui.notify(`Could not apply ${nombre}: ${resultado.error ?? "unknown theme"}`, "error");
            }
        },
    });

    // Abre la lista con vista previa. Al cancelar, vuelve al tema de antes.
    async function elegir(ctx: ExtensionCommandContext): Promise<string | undefined> {
        const ajuste = pi.getSettings().theme ?? SISTEMA;
        const original = ctx.ui.theme;
        const nombres = ordenarTemas(ctx.ui.getAllThemes().map(({ name }) => name));
        const elegido = await ctx.ui.custom<string | undefined>((_tui, _theme, _teclas, terminar) =>
            crearSelector(
                nombres.map((nombre) => ({ value: nombre, label: tituloDe(nombre) })),
                original.name ?? ajuste,
                () => ctx.ui.theme,
                (nombre) => {
                    const tema = ctx.ui.getTheme(nombre);
                    if (tema) {
                        ctx.ui.setTheme(tema);
                    }
                },
                terminar,
            ),
        );
        if (!elegido) {
            // Un par claro/oscuro no es un nombre de tema: se repone la instancia.
            ctx.ui.setTheme(ajuste.includes("/") ? original : ajuste);
        }
        return elegido;
    }
}
