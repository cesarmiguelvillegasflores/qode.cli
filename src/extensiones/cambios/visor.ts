import type { Theme } from "@earendil-works/pi-coding-agent";
import { decodePrintableKey, parseKey, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import type { Archivo } from "../../comun/cambios.ts";
import { columnaDe, mostrable, posicionEn } from "../../comun/editor/celdas.ts";
import { Documento } from "../../comun/editor/documento.ts";
import type { Posicion } from "../../comun/editor/documento.ts";
import { pintarLinea } from "../../comun/editor/pintar.ts";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import { COLORES, FONDOS, leerLineas, partir } from "./diff.ts";
import type { LineaDiff } from "./diff.ts";
import { ajustar, aLosLados, pintarCuenta, pintarTipo } from "./linea.ts";
import type { Elegible } from "./lista.ts";
import { textos } from "./textos.ts";

// Las que se preparan de un archivo: nadie repasa más aquí.
const LINEAS_MAXIMAS = 20_000;
// La ruta y una separación.
const FILAS_ARRIBA = 2;
// Las que se ven por encima del primer cambio al abrirlo.
const CONTEXTO = 3;
const RUEDA = 3;
// Más texto tardaría en colorearse.
const COLOREABLE = 200_000;

export interface Opciones {
    // El archivo entero con sus cambios; undefined si su contenido no se puede mostrar.
    leerDiff: (elegido: Elegible) => Promise<string[] | undefined>;
    colorear: (ruta: string, texto: string) => string[];
    copiar: (texto: string) => void;
    theme: Theme;
    redibujar: () => void;
}

interface Leido {
    // Una por fila, también las borradas.
    lineas: LineaDiff[];
    // El texto de esas filas, solo para leer: lleva el cursor y la selección.
    documento: Documento;
    colores: (string | undefined)[] | undefined;
    // Por qué no hay ninguna.
    mensaje: string;
}

// Un tramo de filas; las dos entran.
export interface Tramo {
    desde: number;
    hasta: number;
}

// Un archivo entero con lo agregado y lo eliminado, por el que moverse y donde señalar:
// la columna derecha.
export class Visor {
    private readonly opciones: Opciones;
    private elegido: Elegible | undefined;
    // Al volver a leer los cambios, los archivos son otros y su contenido también.
    private readonly leidos = new WeakMap<Archivo, Leido>();
    private leyendo = false;
    // Dónde estaba el cursor, si se vuelve a leer el mismo archivo.
    private anterior: Posicion | undefined;
    // La primera fila y columna que se ven. Sin fila, la del cursor con contexto.
    private arriba: number | undefined;
    private izquierda = 0;
    // El cursor manda sobre el desplazamiento, salvo tras la rueda.
    private seguirCursor = true;
    private resaltado: Tramo | undefined;
    // Del último dibujo.
    private alto = 1;
    private ancho = 1;
    private colTexto = 0;

    constructor(opciones: Opciones) {
        this.opciones = opciones;
    }

    private get leido() {
        return this.elegido && this.leidos.get(this.elegido.archivo);
    }

    /** Las filas de una página, con una de la anterior. */
    get pagina() {
        return Math.max(1, this.alto - 1);
    }

    get leyendoElegido() {
        return this.elegido !== undefined && !this.leido;
    }

    /** Sus filas, si ya se leyó y se puede ver. */
    get lineas(): readonly LineaDiff[] | undefined {
        const lineas = this.leido?.lineas;
        return lineas && lineas.length > 0 ? lineas : undefined;
    }

    /** La línea del archivo de ahora que hay en el cursor, o la siguiente si se borró. */
    get lineaActual() {
        const { leido } = this;
        if (!leido) {
            return undefined;
        }
        const { linea } = leido.documento.cursor;
        const quedan = ({ tipo }: LineaDiff) => tipo === "mas" || tipo === "igual";
        return (leido.lineas.slice(linea).find(quedan) ?? leido.lineas.findLast(quedan))?.numero;
    }

    /** Hay algo señalado, pero solo espacios o líneas vacías. */
    get senaladoVacio() {
        const documento = this.leido?.documento;
        return documento?.seleccion() !== undefined && documento.seleccionado().trim() === "";
    }

    /** Las filas señaladas. */
    get senalado(): Tramo | undefined {
        const rango = this.leido?.documento.seleccion();
        if (!rango) {
            return undefined;
        }
        const [{ linea: desde }, fin] = rango;
        // Bajar con shift deja el cursor al principio de la siguiente.
        return { desde, hasta: fin.col === 0 && fin.linea > desde ? fin.linea - 1 : fin.linea };
    }

    mostrar(elegido: Elegible | undefined) {
        if (elegido?.archivo === this.elegido?.archivo) {
            return;
        }
        const mismo = elegido?.ruta === this.elegido?.ruta;
        this.anterior = mismo ? (this.leido?.documento.cursor ?? this.anterior) : undefined;
        if (!mismo) {
            this.arriba = undefined;
            this.izquierda = 0;
        }
        this.seguirCursor = true;
        this.resaltado = undefined;
        this.elegido = elegido;
        this.leer();
    }

    olvidarColores() {
        if (this.leido) {
            this.leido.colores = undefined;
        }
    }

    // De uno en uno: al recorrer la lista deprisa se saltan los de en medio, en vez
    // de abrir un git por cada uno.
    private leer() {
        const { elegido } = this;
        if (this.leyendo || !elegido || this.leidos.has(elegido.archivo)) {
            return;
        }
        this.leyendo = true;
        this.opciones
            .leerDiff(elegido)
            .catch(() => undefined)
            .then((diff) => {
                const t = textos();
                const lineas = diff ? prepararLineas(diff) : [];
                const documento = new Documento(lineas.map(({ texto }) => texto).join("\n"));
                const primera = Math.max(0, lineas.findIndex(({ tipo }) => tipo === "mas" || tipo === "menos"));
                const anterior = this.elegido === elegido ? this.anterior : undefined;
                documento.irA(anterior ?? { linea: primera, col: 0 }, false);
                this.leidos.set(elegido.archivo, {
                    lineas,
                    documento,
                    colores: undefined,
                    mensaje: diff ? t.sinLineas : t.opaco,
                });
                this.leyendo = false;
                this.leer();
                this.opciones.redibujar();
            });
    }

    /** Trae esas filas a la vista y atenúa las demás; sin ninguna, deja de hacerlo. */
    resaltar(tramo: Tramo | undefined) {
        this.resaltado = tramo;
        const total = this.lineas?.length ?? 0;
        if (tramo) {
            this.arriba = Math.max(0, Math.min(tramo.desde - 1, total - this.alto));
            this.izquierda = 0;
            this.seguirCursor = false;
        }
    }

    /** Dónde se ven esas filas, contando desde la primera que dibuja `dibujar()`. */
    sitioDe({ desde, hasta }: Tramo) {
        const arriba = this.arriba ?? 0;
        const fila = Math.max(0, Math.min(desde - arriba, this.alto - 1));
        const fin = Math.max(fila, Math.min(hasta - arriba, this.alto - 1));
        return { fila: FILAS_ARRIBA + fila, alto: fin - fila + 1 };
    }

    /** El primer grupo de líneas que cambiaron. */
    get primerCambio(): Tramo | undefined {
        const lineas = this.lineas ?? [];
        const cambia = ({ tipo }: LineaDiff) => tipo === "mas" || tipo === "menos";
        const desde = lineas.findIndex(cambia);
        const sigue = lineas.findIndex((linea, i) => i > desde && !cambia(linea));
        return desde < 0 ? undefined : { desde, hasta: (sigue < 0 ? lineas.length : sigue) - 1 };
    }

    /** Mueve lo que se ve, sin el cursor. */
    desplazar(filas: number) {
        this.arriba = Math.max(0, (this.arriba ?? 0) + filas);
        this.seguirCursor = false;
    }

    /** Quita lo señalado; false si no había nada. */
    soltar() {
        const documento = this.leido?.documento;
        if (!documento?.seleccion()) {
            return false;
        }
        documento.irA(documento.cursor, false);
        return true;
    }

    /** Una tecla para moverse, señalar o copiar; false si no es ninguna. */
    tecla(datos: string) {
        const documento = this.leido?.documento;
        const tecla = parseKey(datos)?.toLowerCase();
        if (!documento) {
            return false;
        }
        const conShift = tecla?.includes("shift+") ?? false;
        const mover = (a: Parameters<Documento["mover"]>[0]) => () => documento.mover(a, conShift);
        const lineas = (n: number) => () => documento.moverLineas(n, conShift);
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
            pageup: lineas(-this.pagina),
            pagedown: lineas(this.pagina),
            space: lineas(this.pagina),
            "ctrl+a": () => documento.seleccionarTodo(),
        };
        const letra = decodePrintableKey(datos) ?? datos;
        const accion =
            letra === "]"
                ? () => this.saltar(1)
                : letra === "["
                  ? () => this.saltar(-1)
                  : tecla && acciones[tecla.replace("shift+", "")];
        if (accion) {
            accion();
            this.seguirCursor = true;
            return true;
        }
        if (tecla === "ctrl+c" && documento.seleccion()) {
            this.opciones.copiar(documento.seleccionado());
            return true;
        }
        return false;
    }

    // Al principio del cambio siguiente o del anterior: un grupo de líneas seguidas.
    private saltar(paso: 1 | -1) {
        const { lineas, documento } = this.leido!;
        const cambia = (i: number) => lineas[i]?.tipo === "mas" || lineas[i]?.tipo === "menos";
        for (let i = documento.cursor.linea + paso; i >= 0 && i < lineas.length; i += paso) {
            if (cambia(i) && !cambia(i - 1)) {
                documento.irA({ linea: i, col: 0 }, false);
                return;
            }
        }
    }

    /** Con la posición contada desde la esquina de lo que dibuja `dibujar()`. */
    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult {
        if (evento.type === "wheel" && evento.wheelDelta) {
            this.desplazar(Math.sign(evento.wheelDelta) * RUEDA);
            return { handled: true };
        }
        const { leido } = this;
        if (evento.button !== "left" || !leido) {
            return { handled: true };
        }
        const { documento } = leido;
        const posicion = (): Posicion => {
            const linea = Math.max(0, Math.min((this.arriba ?? 0) + evento.y - FILAS_ARRIBA, documento.total - 1));
            const x = Math.max(0, evento.x - this.colTexto) + this.izquierda;
            return { linea, col: posicionEn(documento.linea(linea), x) };
        };
        if (evento.type === "press" && evento.y >= FILAS_ARRIBA && evento.y < FILAS_ARRIBA + this.alto) {
            documento.irA(posicion(), evento.shift);
            this.seguirCursor = true;
            return { handled: true, capture: true };
        }
        if (evento.type === "drag") {
            documento.irA(posicion(), true);
            this.seguirCursor = true;
        }
        return { handled: true };
    }

    /** `alto` filas de `ancho` columnas. `activo` si tiene el teclado. */
    dibujar(ancho: number, alto: number, activo: boolean): string[] {
        const archivo = this.elegido?.archivo;
        this.alto = Math.max(1, alto - FILAS_ARRIBA);
        const lineas = [
            archivo ? this.dibujarCabecera(archivo, ancho, activo) : "",
            "",
            ...(archivo ? this.dibujarCuerpo(ancho, activo) : []),
        ];
        return Array.from({ length: alto }, (_, i) => ajustar(lineas[i] ?? "", ancho));
    }

    private dibujarCabecera(archivo: Archivo, ancho: number, activo: boolean) {
        const { theme } = this.opciones;
        const cuenta = pintarCuenta(theme, archivo);
        const libre = Math.max(1, ancho - 2 - visibleWidth(cuenta) - 2);
        const ruta = recortar(escaparLinea(archivo.ruta), libre, "inicio");
        const antes =
            archivo.antes === undefined
                ? ""
                : recortar(`  ← ${escaparLinea(archivo.antes)}`, libre - visibleWidth(ruta), "final");
        return aLosLados(
            `${pintarTipo(theme, archivo)} ` +
                theme.fg(activo ? "accent" : "text", theme.bold(ruta)) +
                theme.fg("dim", antes),
            cuenta,
            ancho,
        );
    }

    private dibujarCuerpo(ancho: number, activo: boolean): string[] {
        const { theme } = this.opciones;
        const { leido } = this;
        if (!leido) {
            return [theme.fg("muted", recortar(textos().leyendo, ancho, "final"))];
        }
        const { lineas, documento } = leido;
        if (lineas.length === 0) {
            return partir(leido.mensaje, ancho).map((fila) => theme.fg("muted", fila));
        }
        leido.colores ??= this.colorear(leido);
        const { colores } = leido;
        const cifras = String(lineas.reduce((mayor, { numero = 0 }) => Math.max(mayor, numero), 0)).length;
        // El número, y el signo entre dos espacios.
        this.colTexto = cifras + 3;
        this.ancho = Math.max(1, ancho - this.colTexto);
        this.colocar(documento);
        const arriba = this.arriba ?? 0;
        return lineas.slice(arriba, arriba + this.alto).map(({ tipo, numero, texto }, i) => {
            const indice = arriba + i;
            const enCursor = activo && indice === documento.cursor.linea;
            const signo = tipo === "mas" ? "+" : tipo === "menos" ? "-" : " ";
            const { resaltado } = this;
            const explicada = resaltado && indice >= resaltado.desde && indice <= resaltado.hasta;
            const apagada = resaltado && !explicada;
            const fondo = apagada ? undefined : FONDOS[tipo];
            const contenido = pintarLinea({
                theme,
                texto,
                coloreada: apagada ? undefined : colores[indice],
                color: apagada ? "dim" : tipo === "igual" ? "text" : COLORES[tipo],
                fondo,
                elegido: documento.elegidoEn(indice),
                cursor: enCursor ? documento.cursor.col : undefined,
                izquierda: this.izquierda,
                ancho: this.ancho,
            });
            const relleno = " ".repeat(Math.max(0, this.ancho - visibleWidth(contenido)));
            const numerada =
                theme.fg(enCursor ? "accent" : "dim", String(numero ?? "").padStart(cifras)) +
                (explicada ? theme.fg("accent", "▌") : " ") +
                theme.fg(COLORES[tipo], `${signo} `);
            // En un sitio mínimo no cabe ni el número.
            return ancho > this.colTexto
                ? (fondo ? theme.bg(fondo, numerada) : numerada) + contenido + (fondo ? theme.bg(fondo, relleno) : relleno)
                : recortar(signo + mostrable(texto).replace(/\t/g, " "), ancho, "final");
        });
    }

    private colocar(documento: Documento) {
        const { cursor } = documento;
        this.arriba ??= cursor.linea - CONTEXTO;
        if (this.seguirCursor) {
            const x = columnaDe(documento.linea(cursor.linea), cursor.col);
            this.arriba = Math.max(Math.min(this.arriba, cursor.linea), cursor.linea - this.alto + 1);
            this.izquierda = Math.max(Math.min(this.izquierda, x), x - this.ancho + 1);
        }
        this.arriba = Math.max(0, Math.min(this.arriba, documento.total - this.alto));
    }

    // Cada lado aparte: juntas, las líneas de antes y las de ahora no son un programa.
    private colorear({ lineas }: Leido): (string | undefined)[] {
        const ruta = this.elegido!.archivo.ruta;
        const colores = Array<string | undefined>(lineas.length).fill(undefined);
        for (const lado of ["menos", "mas"] as const) {
            const suyas = lineas.flatMap(({ tipo }, i) => (tipo === lado || tipo === "igual" ? [i] : []));
            const texto = suyas.map((i) => mostrable(lineas[i]!.texto)).join("\n");
            if (texto.length <= COLOREABLE && lineas.some(({ tipo }) => tipo === lado)) {
                this.opciones.colorear(ruta, texto).forEach((linea, i) => {
                    if (suyas[i] !== undefined) {
                        colores[suyas[i]] = linea;
                    }
                });
            }
        }
        return colores;
    }
}

function prepararLineas(diff: string[]): LineaDiff[] {
    const lineas = leerLineas(diff.slice(0, LINEAS_MAXIMAS))
        // Entre trozos, unos puntos; el primero no los necesita.
        .filter(({ tipo, texto }, i) => i > 0 || tipo !== "trozo" || texto !== "")
        .map((linea) => (linea.tipo === "trozo" ? { ...linea, texto: `⋯ ${linea.texto}`.trimEnd() } : linea));
    const sobran = diff.length - LINEAS_MAXIMAS;
    return sobran > 0 ? [...lineas, { tipo: "aviso", texto: textos().recortado(sobran) }] : lineas;
}
