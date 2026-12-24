import type {
    ExtensionAPI,
    ExtensionContext,
    SessionManager,
} from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { abreviarCarpeta } from "../../comun/carpeta.ts";
import { leerRama } from "../../comun/git.ts";
import { modeloReal } from "../../comun/modelo.ts";
import { pintarCon } from "../../comun/papeles.ts";
import { obtenerTui } from "../../comun/tui.ts";
import { leerActividad } from "./datos.ts";
import { callarComandoDePi, comandoParaRetomar } from "./retomar.ts";
import { cerrarSinConversacion } from "./salida.ts";
import { dibujarDespedida } from "./tarjeta.ts";
import type { Pintar, Resumen } from "./tarjeta.ts";

// Al cerrar con el teclado o /quit, Pi para su TUI antes de avisar; con una
// señal o sin terminal, después, y entonces no hay dónde escribir. El campo no
// está en el tipo público.
function estaParada(tui: TUI) {
    return (tui as unknown as { stopped?: boolean }).stopped === true;
}

// Al cerrar vuelve el fondo de la terminal, sobre el que el texto de un tema
// podría no verse: los datos van con el color de texto de ella.
function crearPintar(tui: TUI, ctx: ExtensionContext): Pintar {
    return (color, texto) => {
        if (color === "logo") {
            return pintarCon(tui, ctx.ui.theme, "logo", texto);
        }
        return color === "etiqueta" ? `\x1b[2m${texto}\x1b[22m` : texto;
    };
}

// La despedida al cerrar qode.cli: null y el resumen de la sesión, en vez de la
// conversación y el comando de Pi. Va la última en cli.ts: después de `temas`,
// que devuelve a la terminal sus colores.
export function despedida(pi: ExtensionAPI) {
    let tui: TUI | undefined;
    cerrarSinConversacion();

    async function resumir(ctx: ExtensionContext): Promise<Resumen | undefined> {
        const sesion = ctx.sessionManager as SessionManager;
        const actividad = leerActividad(sesion.getEntries(), sesion.getSessionName());
        return (
            actividad && {
                ...actividad,
                duracion: process.uptime() * 1000,
                modelo: modeloReal(ctx)?.id,
                carpeta: abreviarCarpeta(ctx.cwd),
                rama: await leerRama(pi.exec.bind(pi), ctx.cwd),
                comando: comandoParaRetomar(sesion),
            }
        );
    }

    pi.on("session_start", (_e, ctx) => {
        tui = ctx.mode === "tui" ? obtenerTui(ctx) : undefined;
    });

    pi.on("session_shutdown", async ({ reason }, ctx) => {
        if (reason !== "quit" || !tui || !estaParada(tui)) {
            return;
        }
        const lineas = dibujarDespedida(
            await resumir(ctx),
            tui.terminal.columns,
            crearPintar(tui, ctx),
        );
        tui.terminal.write(`${lineas.join("\n")}\n`);
        callarComandoDePi(ctx.sessionManager as SessionManager);
    });
}
