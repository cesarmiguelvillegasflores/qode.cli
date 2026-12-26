import { columnaDe, posicionEn } from "./celdas.ts";

const segmentador = new Intl.Segmenter();

export interface Posicion {
    linea: number;
    // En el texto de la línea, no en la terminal.
    col: number;
}

interface Linea {
    texto: string;
    // Su propio final (\n, \r\n o \r): un archivo puede mezclarlos. La última no
    // tiene.
    fin: string;
}

interface Cambio {
    desde: Posicion;
    // Por líneas y no como texto: un \r y un \n de líneas distintas que quedaran
    // juntos se leerían como un solo salto.
    quitado: Linea[];
    puesto: Linea[];
    cursorAntes: Posicion;
    // Identifica el estado del documento después del cambio.
    version: number;
    // Aún puede crecer con lo que se siga escribiendo.
    abierto: boolean;
}

// Qué líneas cambiaron: desde cuál, cuántas había y cuántas hay.
export type AlCambiar = (desde: number, habia: number, hay: number) => void;

const antes = (a: Posicion, b: Posicion) => a.linea < b.linea || (a.linea === b.linea && a.col < b.col);

function partir(texto: string): Linea[] {
    const lineas: Linea[] = [];
    let desde = 0;
    for (const { 0: fin, index } of texto.matchAll(/\r\n|\n|\r/g)) {
        lineas.push({ texto: texto.slice(desde, index), fin });
        desde = index + fin.length;
    }
    return [...lineas, { texto: texto.slice(desde), fin: "" }];
}

const unir = (lineas: readonly Linea[]) => lineas.map(({ texto, fin }) => texto + fin).join("");

/**
 * El texto de un archivo mientras se edita: cursor, selección y deshacer. Lo que no
 * se toca queda igual, también los tabuladores y el final de cada línea.
 */
export class Documento {
    cursor: Posicion = { linea: 0, col: 0 };
    // El otro extremo de la selección.
    ancla: Posicion | undefined;
    alCambiar: AlCambiar = () => {};
    private readonly marca: string;
    private readonly lineas: Linea[];
    private hechos: Cambio[] = [];
    private deshechos: Cambio[] = [];
    private versiones = 0;
    private guardada = 0;
    // La columna de la terminal que se intenta mantener al subir y bajar.
    private deseada: number | undefined;

    constructor(contenido: string) {
        // La marca de orden de bytes no se ve, pero se conserva.
        this.marca = contenido.startsWith("\ufeff") ? "\ufeff" : "";
        this.lineas = partir(contenido.slice(this.marca.length));
    }

    get total() {
        return this.lineas.length;
    }

    linea(indice: number) {
        return this.lineas[indice]?.texto ?? "";
    }

    contenido() {
        return this.marca + unir(this.lineas);
    }

    /** El texto de cada línea, sin sus finales. */
    textos() {
        return this.lineas.map(({ texto }) => texto);
    }

    private get version() {
        return this.hechos.at(-1)?.version ?? 0;
    }

    get modificado() {
        return this.version !== this.guardada;
    }

    /** Lo que se está guardando: `confirmar()` lo da por guardado si sale bien. */
    prepararGuardado() {
        this.cerrarGrupo();
        const { version } = this;
        return { contenido: this.contenido(), confirmar: () => (this.guardada = version) };
    }

    seleccion(): [desde: Posicion, hasta: Posicion] | undefined {
        const { ancla, cursor } = this;
        if (!ancla || (ancla.linea === cursor.linea && ancla.col === cursor.col)) {
            return undefined;
        }
        return antes(ancla, cursor) ? [ancla, cursor] : [cursor, ancla];
    }

    /** Lo seleccionado de esa línea, con su salto; `hasta` no entra. */
    elegidoEn(indice: number): { desde: number; hasta: number } {
        const rango = this.seleccion();
        if (!rango || indice < rango[0].linea || indice > rango[1].linea) {
            return { desde: 0, hasta: 0 };
        }
        return {
            desde: indice === rango[0].linea ? rango[0].col : 0,
            hasta: indice === rango[1].linea ? rango[1].col : Infinity,
        };
    }

    seleccionado() {
        const rango = this.seleccion();
        return rango ? unir(this.entre(...rango)) : "";
    }

    seleccionarTodo() {
        this.irA(this.final(), false);
        this.ancla = { linea: 0, col: 0 };
    }

    irA(posicion: Posicion, seleccionando: boolean) {
        this.colocar(posicion, seleccionando);
        this.deseada = undefined;
    }

    mover(a: "izquierda" | "derecha" | "palabraAntes" | "palabraDespues" | "inicio" | "fin" | "principio" | "final", seleccionando: boolean) {
        const rango = this.seleccion();
        if (rango && !seleccionando && (a === "izquierda" || a === "derecha")) {
            this.irA(a === "izquierda" ? rango[0] : rango[1], false);
            return;
        }
        const { cursor } = this;
        const texto = this.linea(cursor.linea);
        const destinos: Record<typeof a, () => Posicion> = {
            izquierda: () => this.anterior(cursor),
            derecha: () => this.siguiente(cursor),
            palabraAntes: () => this.palabraAntes(cursor),
            palabraDespues: () => this.palabraDespues(cursor),
            inicio: () => {
                // Primero, donde empieza el texto; después, el principio.
                const sangria = /^\s*/.exec(texto)![0].length;
                return { linea: cursor.linea, col: cursor.col === sangria ? 0 : sangria };
            },
            fin: () => ({ linea: cursor.linea, col: texto.length }),
            principio: () => ({ linea: 0, col: 0 }),
            final: () => this.final(),
        };
        this.irA(destinos[a](), seleccionando);
    }

    moverLineas(lineas: number, seleccionando: boolean) {
        const { cursor } = this;
        const x = this.deseada ?? columnaDe(this.linea(cursor.linea), cursor.col);
        const linea = cursor.linea + lineas;
        if (linea < 0 || linea >= this.total) {
            this.irA(linea < 0 ? { linea: 0, col: 0 } : this.final(), seleccionando);
            return;
        }
        this.colocar({ linea, col: posicionEn(this.linea(linea), x) }, seleccionando);
        this.deseada = x;
    }

    /** Pone un texto en el cursor, o en lugar de lo seleccionado. */
    escribir(texto: string) {
        const nuevo = partir(texto.replace(/\r\n|\r|\n/g, this.finDeLinea()));
        const esLetra = nuevo.length === 1 && /^\S$/u.test(nuevo[0]!.texto);
        const [desde, hasta] = this.seleccion() ?? [this.cursor, this.cursor];
        const ultimo = this.hechos.at(-1);
        const sigue =
            ultimo?.abierto &&
            !this.seleccion() &&
            esLetra &&
            this.igual(this.tras(ultimo.desde, ultimo.puesto), desde);
        if (sigue) {
            // Una palabra se deshace entera, no letra a letra.
            this.reemplazar(desde, hasta, nuevo);
            ultimo.puesto.at(-1)!.texto += nuevo[0]!.texto;
            ultimo.version = ++this.versiones;
            this.deshechos = [];
            this.irA(this.tras(desde, nuevo), false);
            return;
        }
        this.cambiar(desde, hasta, nuevo, esLetra);
    }

    /** Una línea nueva con la sangría de la actual. */
    saltar() {
        const [desde] = this.seleccion() ?? [this.cursor];
        const sangria = /^[ \t]*/.exec(this.linea(desde.linea).slice(0, desde.col))![0];
        this.escribir(`\n${sangria}`);
    }

    borrar(que: "antes" | "despues" | "palabraAntes" | "palabraDespues") {
        const rango = this.seleccion();
        const { cursor } = this;
        const [desde, hasta] =
            rango ??
            (que === "antes"
                ? [this.anterior(cursor), cursor]
                : que === "despues"
                  ? [cursor, this.siguiente(cursor)]
                  : que === "palabraAntes"
                    ? [this.palabraAntes(cursor), cursor]
                    : [cursor, this.palabraDespues(cursor)]);
        if (!this.igual(desde, hasta)) {
            this.cambiar(desde, hasta, partir(""), false);
        }
    }

    /** Tab: con varias líneas seleccionadas las mete hacia dentro. */
    sangrar() {
        const rango = this.seleccion();
        if (rango && rango[0].linea !== rango[1].linea) {
            const unidad = this.unidadDeSangria();
            this.cambiarLineas((texto) => (texto === "" ? texto : unidad + texto));
        } else {
            const unidad = this.unidadDeSangria();
            const [desde] = rango ?? [this.cursor];
            const x = columnaDe(this.linea(desde.linea), desde.col);
            this.escribir(unidad === "\t" ? unidad : " ".repeat(unidad.length - (x % unidad.length)));
        }
    }

    dessangrar() {
        const unidad = this.unidadDeSangria();
        const espacios = unidad === "\t" ? 4 : unidad.length;
        this.cambiarLineas((texto) => texto.replace(new RegExp(`^(\\t| {1,${espacios}})`), ""));
    }

    deshacer() {
        const cambio = this.hechos.pop();
        if (cambio) {
            this.reemplazar(cambio.desde, this.tras(cambio.desde, cambio.puesto), cambio.quitado);
            this.deshechos.push({ ...cambio, abierto: false });
            this.irA(cambio.cursorAntes, false);
        }
        return cambio !== undefined;
    }

    rehacer() {
        const cambio = this.deshechos.pop();
        if (cambio) {
            this.reemplazar(cambio.desde, this.tras(cambio.desde, cambio.quitado), cambio.puesto);
            this.hechos.push(cambio);
            this.irA(this.tras(cambio.desde, cambio.puesto), false);
        }
        return cambio !== undefined;
    }

    private cambiar(desde: Posicion, hasta: Posicion, puesto: Linea[], abierto: boolean) {
        const quitado = this.entre(desde, hasta);
        this.cerrarGrupo();
        this.hechos.push({ desde, quitado, puesto, cursorAntes: this.cursor, version: ++this.versiones, abierto });
        this.deshechos = [];
        this.reemplazar(desde, hasta, puesto);
        this.irA(this.tras(desde, puesto), false);
    }

    // Cambia el principio de las líneas seleccionadas en un solo paso, sin perder
    // la selección.
    private cambiarLineas(cambio: (texto: string) => string) {
        const [desde, hasta] = this.seleccion() ?? [this.cursor, this.cursor];
        // Una línea de la que solo está seleccionado el salto anterior no cuenta.
        const ultima = hasta.linea > desde.linea && hasta.col === 0 ? hasta.linea - 1 : hasta.linea;
        const inicio = { linea: desde.linea, col: 0 };
        const final = { linea: ultima, col: this.linea(ultima).length };
        const lineas = this.entre(inicio, final);
        const nuevo = lineas.map(({ texto, fin }) => ({ texto: cambio(texto), fin }));
        if (nuevo.every(({ texto }, i) => texto === lineas[i]!.texto)) {
            return;
        }
        const { cursor, ancla } = this;
        const corridas = new Map(lineas.map(({ texto }, i) => [desde.linea + i, cambio(texto).length - texto.length]));
        const correr = ({ linea, col }: Posicion) => ({
            linea,
            col: Math.max(0, col + (col === 0 && this.seleccion() ? 0 : (corridas.get(linea) ?? 0))),
        });
        const destinos = [correr(cursor), ancla && correr(ancla)] as const;
        this.cambiar(inicio, final, nuevo, false);
        this.irA(destinos[0], false);
        this.ancla = destinos[1];
    }

    private cerrarGrupo() {
        const ultimo = this.hechos.at(-1);
        if (ultimo) {
            ultimo.abierto = false;
        }
    }

    private colocar(posicion: Posicion, seleccionando: boolean) {
        this.ancla = seleccionando ? (this.ancla ?? this.cursor) : undefined;
        const linea = Math.max(0, Math.min(posicion.linea, this.total - 1));
        const texto = this.linea(linea);
        const col = Math.max(0, Math.min(posicion.col, texto.length));
        // Nunca en medio de un carácter de varias unidades, como un emoji.
        this.cursor = { linea, col: segmentador.segment(texto).containing(col)?.index ?? col };
    }

    private reemplazar(desde: Posicion, hasta: Posicion, nuevo: readonly Linea[]) {
        const nuevas = nuevo.map((linea) => ({ ...linea }));
        const ultima = this.lineas[hasta.linea]!;
        nuevas[0]!.texto = this.linea(desde.linea).slice(0, desde.col) + nuevas[0]!.texto;
        const final = nuevas.at(-1)!;
        final.texto += ultima.texto.slice(hasta.col);
        final.fin = ultima.fin;
        const habia = hasta.linea - desde.linea + 1;
        this.lineas.splice(desde.linea, habia, ...nuevas);
        this.alCambiar(desde.linea, habia, nuevas.length);
    }

    // Un trozo del documento: su última línea no lleva final, como al partir un texto.
    private entre(desde: Posicion, hasta: Posicion): Linea[] {
        return this.lineas.slice(desde.linea, hasta.linea + 1).map(({ texto, fin }, i) => {
            const esUltima = desde.linea + i === hasta.linea;
            return {
                texto: texto.slice(i === 0 ? desde.col : 0, esUltima ? hasta.col : undefined),
                fin: esUltima ? "" : fin,
            };
        });
    }

    // Dónde acaba un trozo que empieza en esa posición.
    private tras(desde: Posicion, lineas: readonly Linea[]): Posicion {
        const { length } = lineas.at(-1)!.texto;
        return lineas.length === 1
            ? { linea: desde.linea, col: desde.col + length }
            : { linea: desde.linea + lineas.length - 1, col: length };
    }

    private final(): Posicion {
        const linea = this.total - 1;
        return { linea, col: this.linea(linea).length };
    }

    private igual(a: Posicion, b: Posicion) {
        return a.linea === b.linea && a.col === b.col;
    }

    private anterior({ linea, col }: Posicion): Posicion {
        if (col > 0) {
            return { linea, col: segmentador.segment(this.linea(linea)).containing(col - 1)!.index };
        }
        return linea > 0 ? { linea: linea - 1, col: this.linea(linea - 1).length } : { linea, col };
    }

    private siguiente({ linea, col }: Posicion): Posicion {
        const letra = segmentador.segment(this.linea(linea)).containing(col);
        if (letra) {
            return { linea, col: letra.index + letra.segment.length };
        }
        return linea < this.total - 1 ? { linea: linea + 1, col: 0 } : { linea, col };
    }

    private palabraAntes(posicion: Posicion): Posicion {
        const { linea, col } = posicion;
        if (col === 0) {
            return this.anterior(posicion);
        }
        const resto = this.linea(linea).slice(0, col).replace(/([\p{L}\p{M}\p{N}_]+|[^\p{L}\p{M}\p{N}_\s]+|^)\s*$/u, "");
        return { linea, col: resto.length };
    }

    private palabraDespues(posicion: Posicion): Posicion {
        const { linea, col } = posicion;
        const resto = this.linea(linea).slice(col);
        if (resto === "") {
            return this.siguiente(posicion);
        }
        return { linea, col: col + /^\s*([\p{L}\p{M}\p{N}_]+|[^\p{L}\p{M}\p{N}_\s]+|$)/u.exec(resto)![0].length };
    }

    // Los que ya usa el archivo.
    private finDeLinea() {
        return this.lineas[0]!.fin || "\n";
    }

    private unidadDeSangria() {
        for (const { texto } of this.lineas) {
            const sangria = /^(\t| {2,8}(?=\S))/.exec(texto)?.[0];
            if (sangria) {
                return sangria;
            }
        }
        return "    ";
    }
}
