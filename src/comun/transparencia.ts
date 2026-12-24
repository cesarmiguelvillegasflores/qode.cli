import { compositeTuiLine, sliceByColumn, stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";

// Pi compone cada overlay como un rectángulo opaco: hasta sus espacios tapan
// lo que hay debajo con el fondo de la terminal. Las líneas marcadas se
// componen celda a celda: lo que queda fuera de la silueta de null, o de los
// bordes de un globo o un panel, deja ver lo de debajo; los bordes toman su
// fondo, y lo de dentro (la cara, el interior) conserva el de la terminal.

// «fuera»: un espacio unido al borde del bloque por otros espacios; no se
// pinta. «borde»: una celda dibujada cuya parte vacía da afuera; se pinta con
// el fondo de lo que hay debajo. «opaca»: se pinta como siempre.
export type Celda = "fuera" | "borde" | "opaca";

type Lado = "arriba" | "abajo" | "izquierda" | "derecha";
const TODOS: readonly Lado[] = ["arriba", "abajo", "izquierda", "derecha"];

// Hacia dónde queda la parte vacía de cada medio bloque o cuadrante. Un bloque
// lleno no tiene ninguna; cualquier otro carácter (el borde del globo, la
// colita) se trata como vacío por todos lados.
const VACIOS: Record<string, readonly Lado[]> = {
    "█": [],
    "▀": ["abajo"],
    "▄": ["arriba"],
    "▌": ["derecha"],
    "▐": ["izquierda"],
    "▖": ["arriba", "derecha"],
    "▗": ["arriba", "izquierda"],
    "▘": ["abajo", "derecha"],
    "▝": ["abajo", "izquierda"],
    "▛": ["abajo", "derecha"],
    "▜": ["abajo", "izquierda"],
    "▙": ["arriba", "derecha"],
    "▟": ["arriba", "izquierda"],
    "▚": TODOS,
    "▞": TODOS,
};

const PASOS: Record<Lado, [number, number]> = {
    arriba: [-1, 0],
    abajo: [1, 0],
    izquierda: [0, -1],
    derecha: [0, 1],
};

const segmentador = new Intl.Segmenter(undefined, { granularity: "grapheme" });

// Las celdas de una línea sin estilos: un carácter por columna; la segunda
// columna de uno ancho queda como "" (dibujada).
function celdas(linea: string): string[] {
    const resultado: string[] = [];
    for (const { segment } of segmentador.segment(stripTerminalSequences(linea))) {
        const ancho = visibleWidth(segment);
        if (ancho === 0) {
            continue;
        }
        resultado.push(segment, ...Array<string>(ancho - 1).fill(""));
    }
    return resultado;
}

// Qué celdas de un bloque de líneas se pintan y cómo.
export function mascara(lineas: string[]): Celda[][] {
    const rejilla = lineas.map(celdas);
    const ancho = Math.max(0, ...rejilla.map((fila) => fila.length));
    const alto = rejilla.length;
    const car = (f: number, c: number) => rejilla[f]?.[c] ?? " ";
    const fuera = rejilla.map(() => Array<boolean>(ancho).fill(false));

    // Los espacios del contorno, y desde ellos los unidos por otros espacios.
    const pendientes: [number, number][] = [];
    for (let f = 0; f < alto; f++) {
        for (let c = 0; c < ancho; c++) {
            if ((f === 0 || c === 0 || f === alto - 1 || c === ancho - 1) && car(f, c) === " ") {
                fuera[f]![c] = true;
                pendientes.push([f, c]);
            }
        }
    }
    while (pendientes.length > 0) {
        const [f, c] = pendientes.pop()!;
        for (const [df, dc] of Object.values(PASOS)) {
            const [nf, nc] = [f + df, c + dc];
            if (nf >= 0 && nf < alto && nc >= 0 && nc < ancho && !fuera[nf]![nc] && car(nf, nc) === " ") {
                fuera[nf]![nc] = true;
                pendientes.push([nf, nc]);
            }
        }
    }

    const daAfuera = (f: number, c: number, lado: Lado) => {
        const [nf, nc] = [f + PASOS[lado][0], c + PASOS[lado][1]];
        return nf < 0 || nf >= alto || nc < 0 || nc >= ancho || fuera[nf]![nc]!;
    };
    return rejilla.map((_, f) =>
        Array.from({ length: ancho }, (_, c): Celda => {
            if (fuera[f]![c]) {
                return "fuera";
            }
            const caracter = car(f, c);
            if (caracter === " " || caracter === "") {
                return "opaca";
            }
            const vacios = VACIOS[caracter] ?? TODOS;
            return vacios.some((lado) => daAfuera(f, c, lado)) ? "borde" : "opaca";
        }),
    );
}

const SECUENCIA = /^\x1b(?:\[[0-?]*[ -/]*[@-~]|\][\s\S]*?(?:\x07|\x1b\\)|_[\s\S]*?(?:\x07|\x1b\\)|[\s\S])/;

// El fondo tras aplicar los parámetros de un SGR.
function aplicarSgr(fondo: string, parametros: string): string {
    const lista = parametros === "" ? ["0"] : parametros.split(";");
    for (let i = 0; i < lista.length; i++) {
        const p = lista[i]!;
        if (p.includes(":")) {
            if (p.startsWith("48:")) {
                fondo = `\x1b[${p}m`;
            }
            continue;
        }
        const n = Number(p || "0");
        if (n === 0 || n === 49) {
            fondo = "";
        } else if ((n >= 40 && n <= 47) || (n >= 100 && n <= 107)) {
            fondo = `\x1b[${n}m`;
        } else if (n === 38 || n === 48 || n === 58) {
            // Color extendido: 5;n o 2;r;g;b.
            const cuantos = lista[i + 1] === "5" ? 2 : lista[i + 1] === "2" ? 4 : 0;
            if (n === 48 && cuantos > 0) {
                fondo = `\x1b[${lista.slice(i, i + 1 + cuantos).join(";")}m`;
            }
            i += cuantos;
        }
    }
    return fondo;
}

// El fondo activo en cada columna de una línea, hasta `hasta` (sin incluir):
// la secuencia que lo pone, o "" si es el de la terminal.
export function fondos(linea: string, hasta: number): string[] {
    const resultado: string[] = [];
    let fondo = "";
    let i = 0;
    while (i < linea.length && resultado.length < hasta) {
        if (linea[i] === "\x1b") {
            const secuencia = SECUENCIA.exec(linea.slice(i))?.[0] ?? "\x1b";
            const sgr = /^\x1b\[([0-9;:]*)m$/.exec(secuencia);
            if (sgr) {
                fondo = aplicarSgr(fondo, sgr[1]!);
            }
            i += secuencia.length;
            continue;
        }
        let fin = linea.indexOf("\x1b", i);
        if (fin === -1) {
            fin = linea.length;
        }
        for (const { segment } of segmentador.segment(linea.slice(i, fin))) {
            for (let k = 0; k < visibleWidth(segment); k++) {
                resultado.push(fondo);
            }
        }
        i = fin;
    }
    return resultado;
}

export function fondoEn(linea: string, col: number): string {
    return fondos(linea, col + 1)[col] ?? "";
}

// Pone `fondo` justo antes del primer carácter visible de un trozo con estilos.
function conFondo(trozo: string, fondo: string): string {
    if (fondo === "") {
        return trozo;
    }
    let i = 0;
    while (i < trozo.length && trozo[i] === "\x1b") {
        i += SECUENCIA.exec(trozo.slice(i))?.[0].length ?? 1;
    }
    return trozo.slice(0, i) + fondo + trozo.slice(i);
}

// Compone una línea de null sobre la de debajo, solo en sus celdas que no
// están «fuera», por tramos seguidos del mismo tipo y fondo.
export function componer(base: string, linea: string, celdasLinea: Celda[], col: number, total: number): string {
    const fondoBase = fondos(base, col + celdasLinea.length);
    const fondoDe = (c: number) => (celdasLinea[c] === "borde" ? (fondoBase[col + c] ?? "") : "");
    let resultado = base;
    let c = 0;
    while (c < celdasLinea.length) {
        if (celdasLinea[c] === "fuera") {
            c++;
            continue;
        }
        const tipo = celdasLinea[c];
        const fondo = fondoDe(c);
        let fin = c + 1;
        while (fin < celdasLinea.length && celdasLinea[fin] === tipo && fondoDe(fin) === fondo) {
            fin++;
        }
        const trozo = sliceByColumn(linea, c, fin - c, true);
        resultado = compositeTuiLine(resultado, conFondo(trozo, fondo), col + c, fin - c, total);
        c = fin;
    }
    return resultado;
}

type Componer = (base: string, linea: string, col: number, ancho: number, total: number) => string;

// Las líneas que se componen con transparencia, con su máscara. Las dibujan
// también componentes que no ven la TUI (enmarcar), así que el registro es
// común; se olvidan las más antiguas para que no crezca sin fin.
const registro = new Map<string, Celda[]>();
const MAXIMO_REGISTRADAS = 4000;
const envueltas = new WeakSet<object>();

// Envuelve el compositeLineAt de Pi (interno, como viewportTop: compararlo al
// actualizar Pi) para que componga así las líneas marcadas. Sin él, todo se
// compone opaco como antes. Basta una vez por TUI; repetirlo no hace nada.
export function transparentar(tui: object) {
    const conMetodo = tui as { compositeLineAt?: Componer };
    const original = conMetodo.compositeLineAt;
    if (envueltas.has(tui) || typeof original !== "function") {
        return;
    }
    envueltas.add(tui);
    conMetodo.compositeLineAt = function (base, linea, col, ancho, total) {
        const celdasLinea = registro.get(linea);
        return celdasLinea
            ? componer(base, linea, celdasLinea, col, total)
            : original.call(this, base, linea, col, ancho, total);
    };
}

// Marca las líneas de un overlay para componerlas con transparencia: con su
// máscara, o la que sale de tomarlas como un bloque entero (mascara()).
export function marcar(lineas: readonly string[], celdas: readonly Celda[][] = mascara([...lineas])) {
    lineas.forEach((linea, i) => {
        registro.delete(linea);
        registro.set(linea, [...celdas[i]!]);
    });
    while (registro.size > MAXIMO_REGISTRADAS) {
        registro.delete(registro.keys().next().value!);
    }
}
