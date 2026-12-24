import type {
    ExtensionAPI,
    ExtensionCommandContext,
    Theme,
} from "@earendil-works/pi-coding-agent";
import { EVENTO_IDIOMA } from "../../comun/idioma.ts";
import {
    SISTEMA,
    TEMAS,
    ordenarTemas,
    tituloDe,
} from "./catalogo.ts";
import {
    RESTAURAR_COLORES,
    cambioDeColores,
    leerColores,
    puedeCambiarColores,
} from "./colores.ts";
import type { ColoresPuestos } from "./colores.ts";
import { crearSelector } from "./selector.ts";
import { textos } from "./textos.ts";

export { argumentosConTemas } from "./argumentos.ts";

// Temas de qode: Pi los carga desde `paletas/` con los argumentos que añade
// `argumentosConTemas()`, y aparecen en /settings; /theme los muestra con
// vista previa. Con uno de ellos activo, la terminal toma su texto y su fondo
// (colores.ts).
export function temas(pi: ExtensionAPI) {
    const colores = leerColores();
    let puestos: ColoresPuestos;
    let escribir: ((datos: string) => void) | undefined;
    // Mientras /theme está abierto: su vista previa no sigue a la terminal.
    let eligiendo = false;
    let revisar = () => {};
    let disponibles = [SISTEMA, ...TEMAS.map(({ nombre }) => nombre)];

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        disponibles = ordenarTemas(ctx.ui.getAllThemes().map(({ name }) => name));

        // Pi no avisa de los cambios de tema (/settings, vistas previas): un
        // overlay sin foco y sin líneas lo comprueba al dibujar, cuando cambia
        // el tema o Pi invalida la pantalla (también al guardar un ajuste).
        void ctx.ui.custom<void>(
            (tui) => {
                let visto: Theme | undefined;
                let pendiente = true;
                escribir = (datos) => tui.terminal.write(datos);
                revisar = () => {
                    pendiente = true;
                    tui.requestRender();
                };
                return {
                    render() {
                        const tema = ctx.ui.theme;
                        if (tema === visto && !pendiente) {
                            return [];
                        }
                        visto = tema;
                        pendiente = false;
                        const activo = puedeCambiarColores(pi.getSettings().theme, eligiendo)
                            ? tema.name
                            : undefined;
                        const cambio = cambioDeColores(puestos, activo, colores);
                        if (cambio) {
                            puestos = cambio.puestos;
                            tui.terminal.write(cambio.secuencia);
                        }
                        return [];
                    },
                    invalidate: () => {
                        pendiente = true;
                    },
                };
            },
            {
                overlay: true,
                overlayOptions: { anchor: "top-left", width: 1, nonCapturing: true },
            },
        );
    });

    pi.on("session_shutdown", (evento) => {
        // En /new, /resume, /fork y /reload los colores se quedan: la sesión
        // siguiente los vuelve a comprobar.
        if (evento.reason === "quit" && puestos && escribir) {
            escribir(RESTAURAR_COLORES);
            puestos = undefined;
        }
    });

    function registrar() {
        pi.registerCommand("theme", {
            description: textos().descripcion,
            getArgumentCompletions: (prefijo) => {
                const opciones = disponibles
                    .filter((nombre) => nombre.startsWith(prefijo.trim()))
                    .map((nombre) => ({ value: nombre, label: nombre, description: tituloDe(nombre) }));
                return opciones.length > 0 ? opciones : null;
            },
            handler: async (argumentos, ctx) => {
                if (ctx.mode !== "tui") {
                    ctx.ui.notify(textos().soloInteractivo, "error");
                    return;
                }
                eligiendo = true;
                try {
                    const nombre = argumentos.trim() || (await elegir(ctx));
                    if (!nombre) {
                        return;
                    }
                    const resultado = ctx.ui.setTheme(nombre);
                    if (!resultado.success) {
                        ctx.ui.notify(textos().noAplicado(nombre, resultado.error ?? textos().desconocido), "error");
                    }
                } finally {
                    // El tema ya está guardado o repuesto: los colores siguen al ajuste.
                    eligiendo = false;
                    revisar();
                }
            },
        });
    }
    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);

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
