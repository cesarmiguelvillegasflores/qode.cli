import type { Theme } from "@earendil-works/pi-coding-agent";
import { fuzzyFilter, getKeybindings, isKeyRepeat, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, Focusable, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { TECLA_CAMBIOS } from "../../comun/atajos.ts";
import type { Archivo, TipoCambio } from "../../comun/cambios.ts";
import type { Elemento } from "../../comun/filas.ts";
import { enmarcar, ladoDelMarco } from "../../comun/marco.ts";
import { Menu } from "../../comun/menu.ts";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import { COLORES, leerLineas, partir } from "./diff.ts";
import type { LineaDiff } from "./diff.ts";
import { textos } from "./textos.ts";

export const ANCHO_VISTA = 100;

const MARGEN = 2;
// Borde, archivo y separación arriba; separación, ayuda y borde abajo.
const FILAS_FIJAS = 6;
// Parte de la terminal que ocupa como mucho.
const ALTO_MAXIMO = 0.8;
// Las que se preparan de un diff: nadie repasa más aquí, y bloquearían la
// pantalla.
const LINEAS_MAXIMAS = 5000;

const ORDEN: readonly TipoCambio[] = ["modificado", "nuevo", "renombrado", "borrado"];

interface Fila extends Elemento {
    archivo: Archivo;
}

export interface Opciones {
    archivos: readonly Archivo[];
    // El que se abre ya, sin pasar por la lista: al salir de él se cierra todo.
    inicial?: Archivo | undefined;
    editar: (archivo: Archivo, linea: number | undefined) => void;
    // undefined si su contenido no se puede mostrar.
    leerDiff: (archivo: Archivo) => Promise<string[] | undefined>;
    theme: Theme;
    filasTerminal: () => number;
    borde: (texto: string) => string;
    redibujar: () => void;
    cerrar: () => void;
}

interface Abierto {
    indice: number;
    // Hasta que git responde.
    lineas?: LineaDiff[];
    mensaje: string;
}

// La lista de archivos cambiados y, al elegir uno, su diff en el mismo panel.
export class Vista implements Component, Focusable {
    private readonly opciones: Opciones;
    private readonly filas: Fila[];
    private readonly menu: Menu<Fila>;
    private abierto: Abierto | undefined;
    private desde = 0;
    private alto = 1;
    private total = 0;
    // Las columnas del botón de editar en el último dibujo.
    private boton: { desde: number; hasta: number } | undefined;
    // Partir las líneas de un diff largo en cada fotograma sería lento.
    private preparado: { de: Abierto; ancho: number; filas: string[] } | undefined;

    constructor(opciones: Opciones) {
        this.opciones = opciones;
        const { theme } = opciones;
        const t = textos();
        this.filas = ORDEN.flatMap((tipo) =>
            opciones.archivos
                .filter((archivo) => archivo.tipo === tipo)
                .map((archivo) => ({
                    archivo,
                    grupo: t.grupos[tipo],
                    titulo: escaparLinea(archivo.ruta),
                    ...(archivo.antes !== undefined && { detalle: `← ${escaparLinea(archivo.antes)}` }),
                })),
        );
        this.menu = new Menu<Fila>({
            id: "cambios",
            elementos: this.filas,
            filtrar: (filas, busqueda) =>
                busqueda.trim() === "" ? filas : fuzzyFilter(filas, busqueda, ({ titulo }) => titulo),
            teclasDe: () => [],
            alLado: ({ archivo }) => pintarLineas(theme, archivo),
            textos: t.menu,
            atajos: [TECLA_CAMBIOS],
            theme,
            filasTerminal: opciones.filasTerminal,
            borde: opciones.borde,
            alElegir: (fila, accion) => {
                if (accion === "confirmar") {
                    this.abrir(this.filas.indexOf(fila));
                } else {
                    this.editar(fila.archivo);
                }
            },
            cerrar: opciones.cerrar,
        });
        if (opciones.inicial) {
            const { ruta } = opciones.inicial;
            this.abrir(this.filas.findIndex(({ archivo }) => archivo.ruta === ruta));
        }
    }

    get focused() {
        return this.menu.focused;
    }

    set focused(valor: boolean) {
        this.menu.focused = valor;
    }

    invalidate() {
        this.preparado = undefined;
    }

    render(anchoTotal: number) {
        return this.abierto ? this.dibujarDiff(this.abierto, anchoTotal) : this.menu.render(anchoTotal);
    }

    handleInput(datos: string) {
        const { abierto } = this;
        if (!abierto) {
            this.menu.handleInput(datos);
            return;
        }
        const teclas = getKeybindings();
        const pagina = Math.max(1, this.alto - 1);
        if (matchesKey(datos, TECLA_CAMBIOS)) {
            if (!isKeyRepeat(datos)) {
                this.opciones.cerrar();
            }
        } else if (teclas.matches(datos, "tui.select.cancel")) {
            if (this.opciones.inicial) {
                this.opciones.cerrar();
            }
            this.abierto = undefined;
        } else if (matchesKey(datos, "e")) {
            if (!isKeyRepeat(datos)) {
                this.editarAbierto(abierto);
            }
        } else if (matchesKey(datos, "left")) {
            this.abrir(abierto.indice - 1);
        } else if (matchesKey(datos, "right")) {
            this.abrir(abierto.indice + 1);
        } else if (teclas.matches(datos, "tui.select.up")) {
            this.mover(-1);
        } else if (teclas.matches(datos, "tui.select.down")) {
            this.mover(1);
        } else if (teclas.matches(datos, "tui.select.pageUp")) {
            this.mover(-pagina);
        } else if (teclas.matches(datos, "tui.select.pageDown") || matchesKey(datos, "space")) {
            this.mover(pagina);
        } else if (matchesKey(datos, "home")) {
            this.mover(-this.total);
        } else if (matchesKey(datos, "end")) {
            this.mover(this.total);
        }
    }

    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (!this.abierto) {
            return this.menu.handleMouse(evento);
        }
        if (evento.type === "wheel" && evento.wheelDelta) {
            this.mover(evento.wheelDelta);
        }
        const { boton } = this;
        const enElBoton =
            boton && evento.y === evento.height - 2 && evento.x >= boton.desde && evento.x < boton.hasta;
        if (evento.type === "click" && evento.button === "left" && enElBoton) {
            this.editarAbierto(this.abierto);
        }
        return { handled: true };
    }

    private editarAbierto({ indice, lineas }: Abierto) {
        // Por la primera línea que cambió.
        this.editar(this.filas[indice]!.archivo, lineas?.find(({ tipo }) => tipo === "mas")?.numero);
    }

    private editar(archivo: Archivo, linea?: number) {
        if (archivo.tipo !== "borrado") {
            this.opciones.editar(archivo, linea);
        }
    }

    private mover(filas: number) {
        this.desde = Math.max(0, Math.min(this.desde + filas, this.total - this.alto));
    }

    private abrir(indice: number) {
        const archivo = this.filas[indice]?.archivo;
        if (!archivo) {
            return;
        }
        const abierto: Abierto = { indice, mensaje: textos().leyendo };
        this.abierto = abierto;
        this.desde = 0;
        this.opciones
            .leerDiff(archivo)
            .catch(() => undefined)
            .then((diff) => {
                abierto.lineas = diff ? prepararLineas(diff) : [];
                abierto.mensaje = diff ? textos().sinLineas : textos().opaco;
                this.preparado = undefined;
                this.opciones.redibujar();
            });
    }

    private dibujarDiff(abierto: Abierto, anchoTotal: number) {
        const { theme, filasTerminal, borde } = this.opciones;
        const ancho = anchoTotal - 2 * ladoDelMarco(anchoTotal);
        const margen = Math.min(MARGEN, Math.floor(ancho / 4));
        const interior = Math.max(1, ancho - 2 * margen);
        const linea = (texto = "") =>
            " ".repeat(margen) + texto + " ".repeat(Math.max(0, ancho - margen - visibleWidth(texto)));

        const filas = this.prepararFilas(abierto, interior);
        this.total = filas.length;
        this.alto = Math.max(1, Math.floor(filasTerminal() * ALTO_MAXIMO) - FILAS_FIJAS);
        this.mover(0);
        const visibles = filas.slice(this.desde, this.desde + this.alto);
        // El alto no depende del archivo: al pasar de uno a otro no se mueve.
        while (visibles.length < this.alto) {
            visibles.push("");
        }

        const { archivo } = this.filas[abierto.indice]!;
        const cuenta = pintarLineas(theme, archivo);
        const ruta = recortar(escaparLinea(archivo.ruta), interior - visibleWidth(cuenta) - 2, "inicio");
        const posicion = `${abierto.indice + 1}/${this.filas.length}`;
        const t = textos();
        // Lo que ya no está no se puede editar.
        const editar = archivo.tipo === "borrado" ? "" : ` ${t.editar} `;
        const anchoBoton = visibleWidth(editar);
        const conBoton = editar !== "" && anchoBoton + posicion.length + 2 <= interior;
        const desde = ladoDelMarco(anchoTotal) + margen;
        this.boton = conBoton ? { desde, hasta: desde + anchoBoton } : undefined;
        const ayuda = recortar(
            t.ayudaDiff,
            Math.max(0, interior - posicion.length - 2 - (conBoton ? anchoBoton + 2 : 0)),
            "final",
        );
        const pie =
            (conBoton ? `${theme.bg("selectedBg", theme.fg("accent", theme.bold(editar)))}  ` : "") +
            theme.fg("dim", ayuda);
        return enmarcar(
            [
                linea(aLosLados(theme.fg("accent", theme.bold(ruta)), cuenta, interior)),
                linea(),
                ...visibles.map(linea),
                linea(),
                linea(aLosLados(pie, theme.fg("dim", posicion), interior)),
            ],
            anchoTotal,
            borde,
        );
    }

    private prepararFilas(abierto: Abierto, ancho: number): string[] {
        if (this.preparado?.de !== abierto || this.preparado.ancho !== ancho) {
            this.preparado = { de: abierto, ancho, filas: this.pintarDiff(abierto, ancho) };
        }
        return this.preparado.filas;
    }

    private pintarDiff({ lineas = [], mensaje }: Abierto, ancho: number): string[] {
        const { theme } = this.opciones;
        if (lineas.length === 0) {
            return partir(mensaje, ancho).map((fila) => theme.fg("muted", fila));
        }
        const cifras = String(Math.max(...lineas.map(({ numero = 0 }) => numero))).length;
        const libre = Math.max(1, ancho - cifras - 3);
        return lineas.flatMap(({ tipo, numero, texto }, i) => {
            if (tipo === "trozo") {
                // Una línea de puntos entre trozos; el primero no la necesita.
                const titulo = recortar(`⋯ ${texto}`.trimEnd(), ancho, "final");
                return i === 0 && texto === "" ? [] : [theme.fg("dim", titulo)];
            }
            const signo = tipo === "mas" ? "+" : tipo === "menos" ? "-" : " ";
            return partir(texto, libre).map((parte, fila) =>
                theme.fg("dim", (fila === 0 ? String(numero ?? "") : "").padStart(cifras)) +
                theme.fg(COLORES[tipo], ` ${signo} ${parte}`),
            );
        });
    }
}

function prepararLineas(diff: string[]): LineaDiff[] {
    const lineas = leerLineas(diff.slice(0, LINEAS_MAXIMAS));
    const sobran = diff.length - LINEAS_MAXIMAS;
    return sobran > 0 ? [...lineas, { tipo: "aviso", texto: textos().recortado(sobran) }] : lineas;
}

function pintarLineas(theme: Theme, { mas, menos, opaco }: Archivo) {
    return opaco
        ? ""
        : `${theme.fg("toolDiffAdded", `+${mas}`)} ${theme.fg("toolDiffRemoved", `-${menos}`)}`;
}

function aLosLados(izquierda: string, derecha: string, ancho: number) {
    const hueco = ancho - visibleWidth(izquierda) - visibleWidth(derecha);
    return hueco < 1 ? izquierda : izquierda + " ".repeat(hueco) + derecha;
}
