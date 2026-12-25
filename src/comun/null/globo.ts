import { visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { RAYA_DERECHA, RAYA_IZQUIERDA, rayasDelMarco } from "../marco.ts";
import type { Colita } from "../marco.ts";
import { escapar } from "../texto.ts";

type Color = "borderAccent" | "accent" | "text" | "muted" | "dim";
export type Pintar = (color: Color, texto: string) => string;

// Lo que mide el texto como mucho, para que el globo se lea de un vistazo.
export const ANCHO_TEXTO = 40;

// La fila del globo donde va la colita que apunta a la mascota.
export const FILA_COLITA = 2;

// Columnas mínimas entre la ayuda y la cuenta.
export const HUECO = 2;

// El pie del globo: la ayuda de teclas a la izquierda y la cuenta (p. ej. el
// número de paso) a la derecha. `ancho` es lo que mide como mínimo, para que
// el globo no cambie de tamaño entre pasos con pies distintos.
export interface Pie {
    // Trozos separados por « · », como «enter seguir · ← volver».
    ayuda: string;
    cuenta: string;
    ancho?: number;
    // La acción de cada trozo de la ayuda, en orden, para quien deja pulsarlos
    // con el puntero (undefined: no es un botón). Sin acciones, nada se pulsa.
    acciones?: readonly (string | undefined)[];
}

const SEPARADOR = " · ";

// Un trozo del pie en su línea: lo que dice, en qué columna empieza y, si es
// un botón, qué hace.
export interface Trozo {
    texto: string;
    col: number;
    accion?: string;
}

// Un botón del globo, en las coordenadas de sus líneas.
export interface BotonGlobo {
    fila: number;
    col: number;
    ancho: number;
    accion: string;
}

// El pie en líneas de `ancho` columnas: los trozos de la ayuda seguidos y, si
// no caben, en varias líneas, sin partir un trozo salvo que no quepa solo (en
// un globo estrecho es cuando más falta hace); la cuenta a la derecha de la
// última si cabe, o debajo.
export function armarPie({ ayuda, cuenta, acciones }: Pie, ancho: number): Trozo[][] {
    // Cada trozo, partido en palabras si no cabe solo en una línea.
    const piezas: { texto: string; accion?: string; sigue: boolean }[] = [];
    (ayuda === "" ? [] : ayuda.split(SEPARADOR)).forEach((trozo, i) => {
        const accion = acciones?.[i];
        const partes = visibleWidth(trozo) <= ancho ? [trozo] : wrapTextWithAnsi(trozo, ancho);
        partes.forEach((texto, j) =>
            piezas.push({ texto, sigue: j > 0, ...(accion !== undefined && { accion }) }),
        );
    });
    const lineas: Trozo[][] = [];
    let linea: Trozo[] = [];
    let usado = 0;
    for (const { texto, accion, sigue } of piezas) {
        const union = linea.length === 0 ? "" : sigue ? " " : SEPARADOR;
        if (linea.length > 0 && usado + visibleWidth(union) + visibleWidth(texto) > ancho) {
            lineas.push(linea);
            linea = [];
            usado = 0;
        }
        if (linea.length > 0) {
            const separacion = sigue ? " " : SEPARADOR;
            linea.push({ texto: separacion, col: usado });
            usado += visibleWidth(separacion);
        }
        linea.push({ texto, col: usado, ...(accion !== undefined && { accion }) });
        usado += visibleWidth(texto);
    }
    if (cuenta !== "" && visibleWidth(cuenta) <= ancho) {
        const enLaUltima = linea.length === 0 || usado + HUECO + visibleWidth(cuenta) <= ancho;
        if (!enLaUltima) {
            lineas.push(linea);
            linea = [];
        }
        linea.push({ texto: cuenta, col: ancho - visibleWidth(cuenta) });
    }
    if (linea.length > 0) {
        lineas.push(linea);
    }
    return lineas;
}

// Una línea del pie con sus trozos en su columna, pintados con `pintar`.
function unir(trozos: Trozo[], pintar: (trozo: Trozo) => string) {
    let texto = "";
    let col = 0;
    for (const trozo of trozos) {
        texto += " ".repeat(Math.max(0, trozo.col - col)) + pintar(trozo);
        col = trozo.col + visibleWidth(trozo.texto);
    }
    return { texto, medida: col };
}

// Las líneas del pie, sin color.
export function lineasDelPie(pie: Pie, ancho: number): string[] {
    return armarPie(pie, ancho).map((trozos) => unir(trozos, ({ texto }) => texto).texto);
}

// El globo de la mascota, con borde redondeado: el texto en un ancho de como
// mucho `anchoTexto` o el pie (o lo que dejen `columnas`), una línea en blanco y el
// pie. La primera columna es la colita (◀) hacia la mascota, a su izquierda,
// salvo que `colita` la ponga en el borde de arriba o en el de abajo.
// Ninguna línea supera `columnas`.
export function dibujarGlobo(
    texto: string,
    pie: Pie,
    columnas: number,
    pintar: Pintar,
    anchoTexto = ANCHO_TEXTO,
    extras: {
        // null tiene el teclado: el borde y el pie resaltan.
        destacado?: boolean;
        // Se llena con dónde quedan los botones del pie.
        botones?: BotonGlobo[];
        colita?: Colita;
    } = {},
): string[] {
    const { destacado = false, botones, colita } = extras;
    // En algunos idiomas el pie no cabe en `ANCHO_TEXTO`: el globo se ensancha.
    const anchoPie = Math.max(
        pie.ancho ?? 0,
        visibleWidth(pie.ayuda) + HUECO + visibleWidth(pie.cuenta),
    );
    // La colita, los dos bordes y un espacio a cada lado.
    const disponible = Math.min(Math.max(anchoTexto, anchoPie), columnas - 5);
    if (disponible < 1) {
        return [];
    }
    const lineas = wrapTextWithAnsi(escapar(texto).replace(/\s+/g, " "), disponible);
    const ancho = Math.min(disponible, Math.max(...lineas.map(visibleWidth), anchoPie));
    const colorPie: Color = destacado ? "accent" : "dim";
    // Los botones, más claros que el resto del pie, para que se vea que se pulsan.
    const colorBoton: Color = destacado ? "accent" : "muted";

    const borde = (texto: string) => pintar(destacado ? "accent" : "borderAccent", texto);
    const fila = (contenido: string, medida: number) =>
        borde(`${RAYA_IZQUIERDA} `) + contenido + " ".repeat(Math.max(0, ancho - medida)) + borde(` ${RAYA_DERECHA}`);
    // Los bordes y un espacio a cada lado.
    const { arriba, abajo } = rayasDelMarco(ancho + 4, borde, colita);
    const cuerpo = [
        arriba,
        ...lineas.map((linea) => fila(pintar("text", linea), visibleWidth(linea))),
        fila("", 0),
        ...armarPie(pie, ancho).map((trozos) => {
            const { texto, medida } = unir(trozos, ({ texto, accion }) =>
                pintar(accion === undefined ? colorPie : colorBoton, texto),
            );
            return fila(texto, medida);
        }),
        abajo,
    ];
    if (botones) {
        // Tras el borde de arriba, el texto y la línea en blanco; cada línea
        // empieza con la colita (o su hueco) si va a la izquierda, la raya y
        // un espacio.
        const antes = colita ? 2 : 3;
        const primera = 1 + lineas.length + 1;
        armarPie(pie, ancho).forEach((trozos, i) => {
            for (const { texto, col, accion } of trozos) {
                if (accion !== undefined) {
                    botones.push({ fila: primera + i, col: antes + col, ancho: visibleWidth(texto), accion });
                }
            }
        });
    }
    if (colita) {
        return cuerpo;
    }
    return cuerpo.map((linea, i) => (i === FILA_COLITA ? borde("◀") : " ") + linea);
}
