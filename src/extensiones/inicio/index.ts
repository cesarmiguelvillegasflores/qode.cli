import { keyText } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { Component, TUI } from "@earendil-works/pi-tui";
import { ATAJO_AYUDA, ATAJO_COMANDOS } from "../../comun/atajos.ts";
import { abreviarCarpeta } from "../../comun/carpeta.ts";
import { leerRama } from "../../comun/git.ts";
import { pintarNull } from "../../comun/null/color.ts";
import { pintarCon } from "../../comun/papeles.ts";
import { escaparLinea } from "../../comun/texto.ts";
import { filasAntesDe } from "../../comun/tui.ts";
import { EVENTO_CHAT, EVENTO_ZONAS, claveDeZonas } from "../../comun/zonas.ts";
import type { AvisoChat, AvisoZonas, EstadoChat } from "../../comun/zonas.ts";
import { dibujarTarjeta, zonasDeTarjeta } from "./tarjeta.ts";
import type { Atajo, Dato, Datos, EstadoTarjeta } from "./tarjeta.ts";
import { textos } from "./textos.ts";

// Filas que ocupan la barra superior y, abajo, el editor (3) y el pie (1) de
// Pi: la pantalla de inicio se centra en las demás.
const FILAS_OCUPADAS = 5;

// La cabecera empieza con una fila vacía, que tapa la barra superior.
const FILAS_ANTES = 1;

// null está en la tarjeta en la bienvenida; al aparecer el chat sale de ella y,
// cuando llega a su lado, «qode.cli» queda solo y centrado.
const TARJETAS: Record<EstadoChat, EstadoTarjeta> = {
    bienvenida: "completa",
    abriendo: "sin-mascota",
    abierto: "solo-logo",
};

// Salvo las del menú de comandos y la ayuda, que son de qode, las teclas
// salen de la configuración de Pi, que el usuario puede cambiar.
function leerAtajos(): Atajo[] {
    const { comandos, parar, ayuda, salir } = textos();
    return [
        { id: "commands", tecla: ATAJO_COMANDOS, accion: comandos },
        { id: "stop", tecla: keyText("app.interrupt"), accion: parar },
        { id: "help", tecla: ATAJO_AYUDA, accion: ayuda },
        { id: "exit", tecla: keyText("app.exit"), accion: salir },
    ].filter(({ tecla }) => tecla !== "");
}

// La columna izquierda del resumen.
function leerInfo(version: string, carpeta: string, rama: string | undefined, herramientas: number): Dato[] {
    const t = textos();
    return [
        { etiqueta: t.version, valor: `v${version}`, destacado: true },
        { etiqueta: t.ruta, valor: escaparLinea(carpeta), recorte: "inicio" },
        { etiqueta: t.git, valor: rama === undefined ? t.sinRama : escaparLinea(rama) },
        { etiqueta: t.herramientas, valor: t.activas(herramientas), destacado: true },
    ];
}

export function inicio(version: string) {
    return (pi: ExtensionAPI) => {
        let chat: EstadoChat = "abierto";
        let redibujar = () => {};
        pi.events.on(EVENTO_CHAT, (datos) => {
            chat = (datos as AvisoChat).estado;
            redibujar();
        });

        pi.on("session_start", (_e, ctx) => {
            redibujar = () => {};
            if (ctx.mode !== "tui") {
                return;
            }
            let zonasAvisadas = "";
            const carpeta = abreviarCarpeta(ctx.cwd);
            // Basta leerla una vez: la tarjeta se va con el primer mensaje.
            let rama: string | undefined;
            void leerRama(pi.exec.bind(pi), ctx.cwd).then((leida) => {
                rama = leida;
                redibujar();
            });

            // Dice dónde están la mascota, el logo y cada atajo, solo cuando
            // cambia. Cuentan desde el principio de la conversación: quien las
            // usa les resta lo desplazado.
            function avisarZonas(tui: TUI, cabecera: Component, datos: Datos, ancho: number) {
                const filas = tui.terminal.rows;
                const antes = (filasAntesDe(tui, cabecera, ancho) ?? 0) + FILAS_ANTES;
                const zonas = zonasDeTarjeta(datos, ancho, filas - FILAS_OCUPADAS).map((zona) => ({
                    ...zona,
                    fila: zona.fila + antes,
                }));
                const clave = claveDeZonas(zonas);
                if (clave !== zonasAvisadas) {
                    zonasAvisadas = clave;
                    pi.events.emit(EVENTO_ZONAS, { origen: "inicio", zonas } satisfies AvisoZonas);
                }
            }

            ctx.ui.setHeader((tui, theme) => {
                redibujar = () => tui.requestRender();
                const cabecera: Component = {
                    // La primera fila queda bajo la barra superior.
                    render: (ancho: number) => {
                        const datos: Datos = {
                            version,
                            info: leerInfo(version, carpeta, rama, pi.getActiveTools().length),
                            atajos: leerAtajos(),
                            mascota: TARJETAS[chat],
                            ...(chat === "bienvenida" && { invitacion: textos().empezar }),
                        };
                        const filas = tui.terminal.rows;
                        avisarZonas(tui, cabecera, datos, ancho);
                        return [
                            "",
                            ...dibujarTarjeta(datos, ancho, filas - FILAS_OCUPADAS, (color, texto) =>
                                color === "mascota"
                                    ? pintarNull(tui, theme, texto)
                                    : pintarCon(theme, color, texto),
                            ),
                        ];
                    },
                    invalidate() {},
                };
                return cabecera;
            });
        });
    };
}
