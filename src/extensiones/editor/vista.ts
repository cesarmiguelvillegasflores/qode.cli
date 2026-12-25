import type { Theme } from "@earendil-works/pi-coding-agent";
import { CURSOR_MARKER, decodePrintableKey, parseKey, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, Focusable, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { enmarcar, ladoDelMarco } from "../../comun/marco.ts";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import { celdasDe, columnaDe, mostrable, posicionEn } from "./celdas.ts";
import type { Resultado } from "./disco.ts";
import { Documento } from "./documento.ts";
import type { Posicion } from "./documento.ts";
import { textos } from "./textos.ts";

export const ANCHO_EDITOR = 120;

const MARGEN = 2;
// Borde, título y separación arriba; separación, ayuda y borde abajo.
const FILAS_FIJAS = 6;
const FILA_TEXTO = 3;
// Parte de la terminal que ocupa.
const ALTO = 0.85;
// Se colorea cuando el usuario deja de escribir: el archivo entero cada vez.
const ESPERA_COLOR = 150;
const COLOREABLE = 300_000;
const RUEDA = 3;

const PEGADO = /^\x1b\[200~([^]*)\x1b\[201~$/;

type Opcion = keyof ReturnType<typeof textos>["opciones"];

interface Pregunta {
    texto: string;
    opciones: readonly Opcion[];
    elegida: number;
    // Cerrar el editor cuando se guarde.
    alCerrar: boolean;
}

export interface Opciones {
    // Como se enseña, sin escapar.
    ruta: string;
    contenido: string;
    linea?: number | undefined;
    // Con `forzar`, aunque el archivo haya cambiado por fuera.
    guardar: (contenido: string, forzar: boolean) => Promise<Resultado>;
    // Lo que hay ahora en el disco, si se puede abrir.
    recargar: () => Promise<string | undefined>;
    colorear: (texto: string) => string[];
    copiar: (texto: string) => void;
    theme: Theme;
    filasTerminal: () => number;
    borde: (texto: string) => string;
    redibujar: () => void;
    cerrar: () => void;
}

// Lo último que se copió, para pegarlo también en otro archivo.
let portapapeles = "";

export class Editor implements Component, Focusable {
    focused = false;
    private readonly opciones: Opciones;
    private documento: Documento;
    // Las líneas ya coloreadas; la que cambió espera sin color.
    private colores: (string | undefined)[] = [];
    private reloj: NodeJS.Timeout | undefined;
    private pregunta: Pregunta | undefined;
    private aviso: { texto: string; color: "success" | "warning" | "error" } | undefined;
    private guardando = false;
    private arriba = 0;
    private izquierda = 0;
    // Del último dibujo.
    private alto = 1;
    private ancho = 1;
    private colTexto = 0;
    private botones: { desde: number; hasta: number; indice: number }[] = [];
    // El cursor manda sobre el desplazamiento, salvo tras la rueda.
    private seguirCursor = true;

    constructor(opciones: Opciones) {
        this.opciones = opciones;
        this.documento = this.abrir(opciones.contenido);
        if (opciones.linea !== undefined) {
            this.documento.irA({ linea: opciones.linea - 1, col: 0 }, false);
            // Con contexto por encima.
            this.arriba = Math.max(0, opciones.linea - 6);
        }
    }

    get modificado() {
        return this.documento.modificado;
    }

    private abrir(contenido: string) {
        const documento = new Documento(contenido);
        documento.alCambiar = (desde, habia, hay) => {
            this.colores.splice(desde, habia, ...Array<undefined>(hay).fill(undefined));
            this.programarColor();
        };
        this.documento = documento;
        this.colorear();
        return documento;
    }

    /** El archivo cambió por fuera. Sin cambios propios, se enseña lo nuevo. */
    cambioFuera(contenido: string | undefined) {
        const t = textos();
        if (contenido === undefined || this.modificado) {
            this.aviso = { texto: t.cambioFuera, color: "warning" };
        } else {
            this.poner(contenido);
            this.aviso = { texto: t.recargado, color: "success" };
        }
        this.opciones.redibujar();
    }

    dispose() {
        clearTimeout(this.reloj);
    }

    invalidate() {
        this.colorear();
    }

    private poner(contenido: string) {
        const { cursor } = this.documento;
        this.abrir(contenido).irA(cursor, false);
    }

    private programarColor() {
        clearTimeout(this.reloj);
        this.reloj = setTimeout(() => {
            this.colorear();
            this.opciones.redibujar();
        }, ESPERA_COLOR);
    }

    private colorear() {
        const texto = this.documento.textos().map(mostrable).join("\n");
        const lineas = texto.length > COLOREABLE ? [] : this.opciones.colorear(texto);
        this.colores = Array.from({ length: this.documento.total }, (_, i) => lineas[i]);
    }

    handleInput(datos: string) {
        if (this.guardando) {
            return;
        }
        this.aviso = undefined;
        if (this.pregunta) {
            this.responder(this.pregunta, datos);
            return;
        }
        this.seguirCursor = true;
        const { documento } = this;
        const pegado = PEGADO.exec(datos);
        if (pegado) {
            documento.escribir(pegado[1]!);
            return;
        }
        const tecla = parseKey(datos)?.toLowerCase();
        const conShift = tecla?.includes("shift+") ?? false;
        const accion = tecla && this.accionDe(tecla.replace("shift+", ""), conShift);
        if (accion) {
            accion();
            return;
        }
        const letra = decodePrintableKey(datos) ?? datos;
        if (!/\p{Cc}/u.test(letra)) {
            documento.escribir(letra);
        }
    }

    private accionDe(tecla: string, conShift: boolean): (() => void) | undefined {
        const { documento } = this;
        const mover = (a: Parameters<Documento["mover"]>[0]) => () => documento.mover(a, conShift);
        const lineas = (n: number) => () => documento.moverLineas(n, conShift);
        const pagina = Math.max(1, this.alto - 1);
        const acciones: Record<string, () => void> = {
            left: mover("izquierda"),
            right: mover("derecha"),
            "ctrl+left": mover("palabraAntes"),
            "alt+left": mover("palabraAntes"),
            "ctrl+right": mover("palabraDespues"),
            "alt+right": mover("palabraDespues"),
            home: mover("inicio"),
            end: mover("fin"),
            "ctrl+home": mover("principio"),
            "ctrl+end": mover("final"),
            up: lineas(-1),
            down: lineas(1),
            pageup: lineas(-pagina),
            pagedown: lineas(pagina),
            enter: () => documento.saltar(),
            tab: () => (conShift ? documento.dessangrar() : documento.sangrar()),
            backspace: () => documento.borrar("antes"),
            delete: () => documento.borrar("despues"),
            "ctrl+backspace": () => documento.borrar("palabraAntes"),
            "alt+backspace": () => documento.borrar("palabraAntes"),
            "ctrl+w": () => documento.borrar("palabraAntes"),
            "ctrl+delete": () => documento.borrar("palabraDespues"),
            "alt+delete": () => documento.borrar("palabraDespues"),
            "ctrl+a": () => documento.seleccionarTodo(),
            "ctrl+c": () => this.copiar(),
            "ctrl+x": () => {
                if (this.copiar()) {
                    documento.borrar("antes");
                }
            },
            "ctrl+v": () => {
                if (portapapeles !== "") {
                    documento.escribir(portapapeles);
                }
            },
            "ctrl+z": () => (conShift ? documento.rehacer() : documento.deshacer()),
            "ctrl+y": () => documento.rehacer(),
            "ctrl+s": () => void this.guardar(false, false),
            escape: () => this.salir(),
        };
        return acciones[tecla];
    }

    private copiar() {
        const texto = this.documento.seleccionado();
        if (texto === "") {
            return false;
        }
        portapapeles = texto;
        this.opciones.copiar(texto);
        this.aviso = { texto: textos().copiado, color: "success" };
        return true;
    }

    private salir() {
        if (!this.modificado) {
            this.opciones.cerrar();
            return;
        }
        this.preguntar(textos().sinGuardar, ["guardar", "descartar", "seguir"], true);
    }

    private preguntar(texto: string, opciones: readonly Opcion[], alCerrar: boolean) {
        this.pregunta = { texto, opciones, elegida: 0, alCerrar };
    }

    private responder(pregunta: Pregunta, datos: string) {
        const { opciones } = pregunta;
        const tecla = parseKey(datos);
        if (tecla === "escape") {
            this.pregunta = undefined;
        } else if (tecla === "left" || tecla === "right" || tecla === "tab") {
            const paso = tecla === "left" ? -1 : 1;
            pregunta.elegida = (pregunta.elegida + paso + opciones.length) % opciones.length;
        } else if (tecla === "enter") {
            this.decidir(pregunta, opciones[pregunta.elegida]!);
        }
    }

    private decidir({ alCerrar }: Pregunta, opcion: Opcion) {
        this.pregunta = undefined;
        switch (opcion) {
            case "guardar":
            case "sobrescribir":
                void this.guardar(opcion === "sobrescribir", alCerrar);
                break;
            case "descartar":
                this.opciones.cerrar();
                break;
            case "recargar":
                void this.recargar();
                break;
            case "seguir":
                break;
        }
    }

    private async recargar() {
        const contenido = await this.opciones.recargar();
        if (contenido === undefined) {
            this.aviso = { texto: textos().motivos.noExiste, color: "error" };
        } else {
            this.poner(contenido);
        }
        this.opciones.redibujar();
    }

    private async guardar(forzar: boolean, alCerrar: boolean) {
        const t = textos();
        const { contenido, confirmar } = this.documento.prepararGuardado();
        this.guardando = true;
        const resultado = await this.opciones.guardar(contenido, forzar);
        this.guardando = false;
        if (resultado.tipo === "guardado") {
            confirmar();
            this.aviso = { texto: t.guardado, color: "success" };
            if (alCerrar) {
                this.opciones.cerrar();
                return;
            }
        } else if (resultado.tipo === "cambiado") {
            this.preguntar(t.cambioFuera, ["seguir", "sobrescribir", "recargar"], alCerrar);
        } else {
            this.aviso = { texto: t.noSeGuarda(resultado.mensaje), color: "error" };
        }
        this.opciones.redibujar();
    }

    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (evento.type === "wheel" && evento.wheelDelta) {
            this.arriba += Math.sign(evento.wheelDelta) * RUEDA;
            this.seguirCursor = false;
            return { handled: true };
        }
        if (evento.button !== "left" || this.guardando) {
            return { handled: true };
        }
        if (this.pregunta) {
            const boton = this.botones.find(({ desde, hasta }) => evento.x >= desde && evento.x < hasta);
            // La fila de la pregunta: la última antes del borde.
            if (evento.type === "click" && boton && evento.y === evento.height - 2) {
                this.decidir(this.pregunta, this.pregunta.opciones[boton.indice]!);
            }
            return { handled: true };
        }
        const enTexto = evento.y >= FILA_TEXTO && evento.y < FILA_TEXTO + this.alto;
        if (evento.type === "press" && enTexto) {
            this.documento.irA(this.posicionDe(evento), evento.shift);
            this.seguirCursor = true;
            return { handled: true, capture: true };
        }
        if (evento.type === "drag") {
            this.documento.irA(this.posicionDe(evento), true);
            this.seguirCursor = true;
        }
        return { handled: true };
    }

    private posicionDe({ x, y }: TuiMouseEvent): Posicion {
        const { documento } = this;
        const linea = Math.max(0, Math.min(this.arriba + y - FILA_TEXTO, documento.total - 1));
        return { linea, col: posicionEn(documento.linea(linea), Math.max(0, x - this.colTexto) + this.izquierda) };
    }

    render(anchoTotal: number) {
        const { theme, filasTerminal, borde } = this.opciones;
        const { documento } = this;
        const lado = ladoDelMarco(anchoTotal);
        const dentro = anchoTotal - 2 * lado;
        const margen = Math.min(MARGEN, Math.floor(dentro / 4));
        const interior = Math.max(1, dentro - 2 * margen);
        const linea = (texto = "") =>
            " ".repeat(margen) + texto + " ".repeat(Math.max(0, dentro - margen - visibleWidth(texto)));

        const cifras = String(documento.total).length;
        this.alto = Math.max(1, Math.floor(filasTerminal() * ALTO) - FILAS_FIJAS);
        this.ancho = Math.max(1, interior - cifras - 2);
        this.colTexto = lado + margen + cifras + 2;
        const { cursor } = documento;
        const x = columnaDe(documento.linea(cursor.linea), cursor.col);
        if (this.seguirCursor) {
            this.arriba = Math.max(Math.min(this.arriba, cursor.linea), cursor.linea - this.alto + 1);
            this.izquierda = Math.max(Math.min(this.izquierda, x), x - this.ancho + 1);
        }
        this.arriba = Math.max(0, Math.min(this.arriba, documento.total - this.alto));

        const cuerpo = Array.from({ length: this.alto }, (_, i) => {
            const indice = this.arriba + i;
            if (indice >= documento.total) {
                return linea();
            }
            const numero = String(indice + 1).padStart(cifras);
            const color = indice === cursor.linea ? "accent" : "dim";
            return linea(`${theme.fg(color, numero)}  ${this.pintarLinea(indice)}`);
        });

        const marca = this.modificado ? " ●" : "";
        // En un panel muy estrecho, solo la ruta.
        const lugar = textos().posicion(cursor.linea + 1, x + 1);
        const posicion = visibleWidth(lugar) * 2 <= interior ? lugar : "";
        const sitio = interior - visibleWidth(posicion) - 1 - visibleWidth(marca);
        const ruta = recortar(escaparLinea(this.opciones.ruta), Math.max(0, sitio), "inicio");
        const hueco = Math.max(1, interior - visibleWidth(ruta + marca + posicion));
        const titulo =
            interior < 4
                ? ""
                : theme.fg("accent", theme.bold(ruta)) +
                  theme.fg("warning", marca) +
                  " ".repeat(hueco) +
                  theme.fg("dim", posicion);
        return enmarcar(
            [linea(titulo), linea(), ...cuerpo, linea(), linea(this.pintarPie(interior, lado + margen))],
            anchoTotal,
            borde,
        );
    }

    private pintarPie(ancho: number, desde: number) {
        const { theme } = this.opciones;
        const t = textos();
        if (this.pregunta) {
            const { texto, opciones, elegida } = this.pregunta;
            const botones = opciones.map((opcion) => ` ${t.opciones[opcion]} `);
            const ocupado = botones.reduce((total, boton) => total + visibleWidth(boton) + 1, 0);
            this.botones = [];
            if (ocupado >= ancho) {
                // Solo la opción elegida; las flechas enseñan las demás.
                return theme.fg("accent", recortar(`‹${botones[elegida]!}›`, ancho, "final"));
            }
            // Los botones importan más que la frase.
            const frase = recortar(texto, Math.max(0, ancho - ocupado - 1), "final");
            let x = desde + visibleWidth(frase) + 1;
            const pintados = botones.map((boton, indice) => {
                this.botones.push({ desde: x, hasta: x + visibleWidth(boton), indice });
                x += visibleWidth(boton) + 1;
                return indice === elegida
                    ? theme.bg("selectedBg", theme.fg("accent", theme.bold(boton)))
                    : theme.fg("muted", boton);
            });
            return `${theme.fg("warning", frase)} ${pintados.join(" ")}`;
        }
        if (this.aviso) {
            return theme.fg(this.aviso.color, recortar(escaparLinea(this.aviso.texto), ancho, "final"));
        }
        return theme.fg("dim", recortar(t.ayuda, ancho, "final"));
    }

    // Lo que se ve de una línea, con sus colores, la selección y el cursor.
    private pintarLinea(indice: number) {
        const { theme } = this.opciones;
        const { documento, izquierda, ancho } = this;
        const texto = documento.linea(indice);
        const { cursor } = documento;
        const rango = documento.seleccion();
        const inicio = !rango || indice < rango[0].linea ? Infinity : indice > rango[0].linea ? 0 : rango[0].col;
        const fin = !rango || indice > rango[1].linea ? 0 : indice < rango[1].linea ? Infinity : rango[1].col;
        const estiloEn = leerEstilos(this.colores[indice], mostrable(texto));

        const celdas = celdasDe(texto);
        const ultima = celdas.at(-1);
        // Una más para el cursor al final y para ver seleccionado el salto de línea.
        const x = ultima ? ultima.x + ultima.ancho : 0;
        celdas.push({ desde: texto.length, hasta: texto.length + 1, x, ancho: 1, texto: " " });

        let salida = "";
        let tramo = "";
        let actual = { estilo: "", elegido: false };
        const cerrar = () => {
            if (tramo !== "") {
                const pintado = actual.estilo === "" ? theme.fg("text", tramo) : `${actual.estilo}${tramo}\x1b[22;23;24;39m`;
                salida += actual.elegido ? theme.bg("selectedBg", pintado) : pintado;
                tramo = "";
            }
        };
        for (const celda of celdas) {
            const desde = celda.x - izquierda;
            if (desde + celda.ancho <= 0) {
                continue;
            }
            if (desde >= ancho) {
                break;
            }
            // Un carácter ancho cortado por un lado no se puede dibujar a medias.
            const visibles = Math.min(ancho, desde + celda.ancho) - Math.max(0, desde);
            const letra = visibles === celda.ancho ? celda.texto : " ".repeat(visibles);
            const estilo = estiloEn(celda.desde);
            const elegido = celda.desde >= inicio && celda.desde < fin;
            if (estilo !== actual.estilo || elegido !== actual.elegido) {
                cerrar();
                actual = { estilo, elegido };
            }
            if (this.focused && !this.pregunta && indice === cursor.linea && celda.desde === cursor.col) {
                cerrar();
                salida += `${CURSOR_MARKER}\x1b[7m${letra}\x1b[27m`;
            } else {
                tramo += letra;
            }
        }
        cerrar();
        return salida;
    }
}

// El estilo que tiene cada posición de una línea coloreada. Sin color si no es ese
// texto, por si el que colorea lo cambió.
function leerEstilos(coloreada: string | undefined, texto: string): (posicion: number) => string {
    if (coloreada === undefined) {
        return () => "";
    }
    const cambios: { desde: number; estilo: string }[] = [];
    let leido = "";
    const activos = new Map<string, string>();
    for (const [trozo, codigo] of coloreada.matchAll(/\x1b\[([\d;]*)m|[^\x1b]+/g)) {
        if (codigo === undefined) {
            leido += trozo;
            continue;
        }
        const primero = Number(codigo.split(";")[0]);
        if (primero === 0) {
            activos.clear();
        } else if (primero === 39 || primero === 22 || primero === 23 || primero === 24) {
            activos.delete(primero === 22 ? "1" : primero === 23 ? "3" : primero === 24 ? "4" : "color");
        } else {
            activos.set(primero < 10 ? String(primero === 2 ? 1 : primero) : "color", trozo);
        }
        cambios.push({ desde: leido.length, estilo: [...activos.values()].join("") });
    }
    if (leido !== texto) {
        return () => "";
    }
    return (posicion) => cambios.findLast(({ desde }) => desde <= posicion)?.estilo ?? "";
}
