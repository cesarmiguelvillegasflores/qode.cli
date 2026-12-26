import type { Theme } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRepeat, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { TECLA_PROCESOS } from "../../shared/shortcuts.ts";
import { formatearTiempo } from "../../shared/format.ts";
import { enmarcar, ladoDelMarco } from "../../shared/frame.ts";
import type { Proceso } from "../../shared/processes.ts";
import { escaparLinea, recortar } from "../../shared/text.ts";
import { textos } from "./texts.ts";

export const ANCHO_VISTA = 78;

const MARGEN = 3;
// El borde, un aire, el título y otro aire.
const FILAS_ARRIBA = 4;
// Aire, el comando entero, aire, los botones, aire y el borde.
const FILAS_ABAJO = 6;

export type Orden = "pausar" | "reanudar" | "terminar";

export interface Opciones {
    procesos: readonly Proceso[];
    // El que sale elegido.
    inicial?: number | undefined;
    // Devuelve por qué no se pudo.
    hacer: (orden: Orden, proceso: Proceso) => Promise<string | undefined>;
    theme: Theme;
    filasTerminal: () => number;
    borde: (texto: string) => string;
    redibujar: () => void;
    cerrar: () => void;
}

interface Boton {
    texto: string;
    pulsar: () => void;
    peligro?: boolean;
}

// Los procesos en segundo plano, para pausarlos, reanudarlos o terminarlos.
export class Vista implements Component {
    private readonly opciones: Opciones;
    private procesos: readonly Proceso[];
    // Por su número: la lista cambia mientras se mira.
    private elegido: number | undefined;
    private readonly terminando = new Set<number>();
    // El que se va a terminar, a falta de confirmarlo.
    private seguro: number | undefined;
    private aviso = "";
    // Para el ratón: la primera fila visible, cuántas hay y dónde quedó cada botón.
    private inicio = 0;
    private alto = 1;
    private puestos: { desde: number; hasta: number; pulsar: () => void }[] = [];

    constructor(opciones: Opciones) {
        this.opciones = opciones;
        this.procesos = opciones.procesos;
        this.elegido = opciones.inicial ?? this.procesos[0]?.pid;
    }

    invalidate() {}

    /** La lista de ahora. Si el elegido ya no está, el que ocupa su sitio. */
    actualizar(procesos: readonly Proceso[]) {
        const { indice } = this;
        this.procesos = procesos;
        if (!procesos.some(({ pid }) => pid === this.elegido)) {
            this.elegido = procesos[Math.min(indice, procesos.length - 1)]?.pid;
            this.seguro = undefined;
        }
        this.opciones.redibujar();
    }

    private get indice() {
        return Math.max(0, this.procesos.findIndex(({ pid }) => pid === this.elegido));
    }

    private get actual(): Proceso | undefined {
        return this.procesos[this.indice];
    }

    handleInput(datos: string) {
        const teclas = getKeybindings();
        this.aviso = "";
        if (matchesKey(datos, TECLA_PROCESOS)) {
            // Mantener pulsada la tecla que lo abrió no lo cierra.
            if (!isKeyRepeat(datos)) {
                this.opciones.cerrar();
            }
        } else if (teclas.matches(datos, "tui.select.cancel")) {
            if (this.seguro === undefined) {
                this.opciones.cerrar();
            }
            this.seguro = undefined;
        } else if (teclas.matches(datos, "tui.select.up")) {
            this.mover(-1);
        } else if (teclas.matches(datos, "tui.select.down")) {
            this.mover(1);
        } else if (isKeyRepeat(datos)) {
            return;
        } else if (matchesKey(datos, "x") || matchesKey(datos, "delete")) {
            this.terminar();
        } else if (this.seguro !== undefined) {
            // Enter también reanuda: aquí no puede significar que sí.
            this.seguro = undefined;
        } else if (teclas.matches(datos, "tui.select.confirm") || matchesKey(datos, "space")) {
            this.alternar();
        }
    }

    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (evento.type === "wheel" && evento.wheelDelta) {
            this.mover(Math.sign(evento.wheelDelta));
        } else if (evento.type === "click" && evento.button === "left") {
            const fila = evento.y - FILAS_ARRIBA;
            if (fila >= 0 && fila < this.alto) {
                this.elegir(this.inicio + fila);
            } else if (evento.y === evento.height - 3) {
                const x = evento.x - ladoDelMarco(evento.width) - MARGEN;
                this.puestos.find(({ desde, hasta }) => x >= desde && x < hasta)?.pulsar();
            }
        }
        return { handled: true };
    }

    private mover(pasos: number) {
        this.elegir(this.indice + pasos);
    }

    private elegir(indice: number) {
        this.seguro = undefined;
        this.elegido = this.procesos[Math.max(0, Math.min(indice, this.procesos.length - 1))]?.pid;
    }

    private alternar() {
        const { actual } = this;
        if (actual && !this.terminando.has(actual.pid)) {
            void this.hacer(actual.pausado ? "reanudar" : "pausar", actual);
        }
    }

    // La primera vez solo pregunta.
    private terminar() {
        const { actual } = this;
        if (!actual || this.terminando.has(actual.pid)) {
            return;
        }
        if (this.seguro !== actual.pid) {
            this.seguro = actual.pid;
            return;
        }
        this.seguro = undefined;
        this.terminando.add(actual.pid);
        void this.hacer("terminar", actual).finally(() => this.terminando.delete(actual.pid));
    }

    private async hacer(orden: Orden, proceso: Proceso) {
        this.aviso = (await this.opciones.hacer(orden, proceso)) ?? "";
        this.opciones.redibujar();
    }

    render(anchoTotal: number) {
        const { theme, borde, filasTerminal } = this.opciones;
        const t = textos();
        const ancho = anchoTotal - 2 * ladoDelMarco(anchoTotal);
        const margen = " ".repeat(Math.min(MARGEN, Math.floor(ancho / 4)));
        const interior = Math.max(1, ancho - 2 * margen.length);
        const linea = (izquierda = "", derecha = "") => {
            const hueco = interior - visibleWidth(izquierda) - visibleWidth(derecha);
            return margen + izquierda + " ".repeat(Math.max(0, hueco)) + (hueco < 0 ? "" : derecha) + margen;
        };

        const total = this.procesos.length;
        this.alto = Math.max(1, Math.min(total, filasTerminal() - FILAS_ARRIBA - FILAS_ABAJO));
        this.inicio = Math.max(
            0,
            Math.min(this.indice, Math.max(this.inicio, this.indice - this.alto + 1), total - this.alto),
        );
        const visibles = this.procesos.slice(this.inicio, this.inicio + this.alto);
        const { actual } = this;
        return enmarcar(
            [
                linea(),
                linea(theme.fg("accent", theme.bold(recortar(t.titulo, interior, "final"))), theme.fg("muted", "esc")),
                linea(),
                ...(total === 0
                    ? [linea(theme.fg("muted", recortar(t.yaNinguno, interior, "final")))]
                    : visibles.map((proceso) => this.dibujarProceso(proceso, ancho, margen))),
                linea(),
                linea(actual && theme.fg("dim", recortar(`PID ${actual.pid} · ${escaparLinea(actual.comando)}`, interior, "final"))),
                linea(),
                linea(this.dibujarPie(interior)),
                linea(),
            ],
            anchoTotal,
            borde,
        );
    }

    private dibujarProceso(proceso: Proceso, ancho: number, margen: string) {
        const { theme } = this.opciones;
        const t = textos();
        const elegido = proceso.pid === this.elegido;
        const [signo, completo] = this.terminando.has(proceso.pid)
            ? [theme.fg("error", "○"), theme.fg("error", t.terminando)]
            : proceso.pausado
              ? [theme.fg("warning", "○"), theme.fg("warning", t.enPausa)]
              : [theme.fg("success", "●"), theme.fg("muted", t.enMarcha(formatearTiempo(Date.now() - proceso.desde)))];
        const interior = Math.max(1, ancho - 2 * margen.length);
        // En una terminal muy estrecha importa más cuál es.
        const estado = visibleWidth(completo) + 8 > interior ? "" : completo;
        const sitio = Math.max(1, interior - 2 - (estado === "" ? 0 : visibleWidth(estado) + 2));
        const comando = recortar(escaparLinea(proceso.comando), sitio, "final");
        const texto = `${signo} ${theme.fg("text", elegido ? theme.bold(comando) : comando)}`;
        const relleno = " ".repeat(Math.max(0, interior - visibleWidth(texto) - visibleWidth(estado)));
        const fila = texto + relleno + estado;
        if (!elegido || margen.length < 2) {
            return margen + fila + margen;
        }
        // La marca y el fondo no tocan el borde.
        const resto = margen.slice(2);
        return ` ${theme.bg("selectedBg", `${theme.fg("accent", "▌")}${resto}${fila}${resto} `)} `;
    }

    private dibujarPie(ancho: number) {
        const { theme } = this.opciones;
        const t = textos();
        this.puestos = [];
        if (this.aviso !== "") {
            return theme.fg("warning", recortar(this.aviso, ancho, "final"));
        }
        const { actual } = this;
        const botones: Boton[] = [];
        if (actual && this.seguro === actual.pid) {
            botones.push(
                { texto: t.seguro, pulsar: () => this.terminar(), peligro: true },
                { texto: t.no, pulsar: () => (this.seguro = undefined) },
            );
        } else if (actual && !this.terminando.has(actual.pid)) {
            botones.push(
                { texto: actual.pausado ? t.reanudar : t.pausar, pulsar: () => this.alternar() },
                { texto: t.terminar, pulsar: () => this.terminar() },
            );
        }
        let linea = "";
        let ocupado = 0;
        for (const { texto, pulsar, peligro } of botones) {
            const boton = ` ${texto} `;
            const hasta = ocupado + visibleWidth(boton);
            if (hasta > ancho) {
                break;
            }
            this.puestos.push({ desde: ocupado, hasta, pulsar });
            linea += `${theme.bg("selectedBg", theme.fg(peligro ? "error" : "accent", theme.bold(boton)))} `;
            ocupado = hasta + 1;
        }
        const ayuda = this.seguro === undefined ? recortar(t.ayuda, Math.max(0, ancho - ocupado - 1), "final") : "";
        return linea + (ayuda === "" ? "" : `${ocupado > 0 ? " " : ""}${theme.fg("dim", ayuda)}`);
    }
}
