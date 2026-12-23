import { keyText } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { Component, TUI } from "@earendil-works/pi-tui";
import { ATAJO_COMANDOS } from "../../comun/atajos.ts";
import { filasAntesDe, filasBajoEditor } from "../../comun/tui.ts";
import { EVENTO_TARJETA, EVENTO_ZONAS, claveDeZonas } from "../../comun/zonas.ts";
import type { AvisoTarjeta, AvisoZonas, EstadoTarjeta, Zona } from "../../comun/zonas.ts";
import { dibujarTarjeta, zonasDeTarjeta } from "./tarjeta.ts";
import type { Atajo, Datos } from "./tarjeta.ts";
import { textos } from "./textos.ts";

// Filas que ocupan la barra superior y, abajo, el editor (3) y el pie (1) de
// Pi: la pantalla de inicio se centra en las demás.
const FILAS_OCUPADAS = 5;

// La cabecera empieza con una fila vacía, que tapa la barra superior.
const FILAS_ANTES = 1;

// El editor de Pi vacío: su línea de arriba, la de texto y la de abajo, sobre
// las `debajo` filas del pie. Sus líneas ya hacen de borde, así que el marco va
// sobre ellas.
function zonaEditor(filas: number, ancho: number, debajo: number): Zona {
    return { id: "editor", fila: filas - debajo - 3, col: 0, ancho, alto: 3, borde: "dentro" };
}

// Salvo la del menú de comandos, que es de qode, las teclas salen de la
// configuración de Pi, que el usuario puede cambiar.
function leerAtajos(): Atajo[] {
    const { comandos, parar, modelo, salir } = textos();
    return [
        { id: "commands", tecla: ATAJO_COMANDOS, accion: comandos },
        { id: "stop", tecla: keyText("app.interrupt"), accion: parar },
        { id: "model", tecla: keyText("app.model.select"), accion: modelo },
        { id: "exit", tecla: keyText("app.exit"), accion: salir },
    ].filter(({ tecla }) => tecla !== "");
}

export function inicio(version: string) {
    return (pi: ExtensionAPI) => {
        // La guía saca a la mascota de la tarjeta durante el recorrido.
        let mascota: EstadoTarjeta = "completa";
        let redibujar = () => {};
        pi.events.on(EVENTO_TARJETA, (datos) => {
            mascota = (datos as AvisoTarjeta).estado;
            redibujar();
        });

        pi.on("session_start", (_e, ctx) => {
            mascota = "completa";
            redibujar = () => {};
            if (ctx.mode !== "tui") {
                return;
            }
            let zonasAvisadas = "";

            // Dice a la guía dónde están la mascota, cada atajo y el editor,
            // solo cuando cambia. Salvo la del editor, cuentan desde el
            // principio de la conversación: la guía les resta lo desplazado.
            function avisarZonas(tui: TUI, cabecera: Component, datos: Datos, ancho: number) {
                const filas = tui.terminal.rows;
                const antes = (filasAntesDe(tui, cabecera, ancho) ?? 0) + FILAS_ANTES;
                const zonas = [
                    ...zonasDeTarjeta(datos, ancho, filas - FILAS_OCUPADAS).map((zona) => ({
                        ...zona,
                        fila: zona.fila + antes,
                    })),
                    zonaEditor(filas, ancho, filasBajoEditor(tui, ancho) ?? 1),
                ];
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
                        const datos = { version, atajos: leerAtajos(), mascota };
                        const filas = tui.terminal.rows;
                        avisarZonas(tui, cabecera, datos, ancho);
                        return [
                            "",
                            ...dibujarTarjeta(datos, ancho, filas - FILAS_OCUPADAS, (color, texto) =>
                                theme.fg(color, texto),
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
