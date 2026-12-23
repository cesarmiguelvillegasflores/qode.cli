import { visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { escapar } from "../../comun/texto.ts";

type Color = "borderAccent" | "text" | "dim";
export type Pintar = (color: Color, texto: string) => string;

// Lo que mide el texto como mucho, para que el globo se lea de un vistazo.
export const ANCHO_TEXTO = 40;

// La fila del globo donde va la colita que apunta a la mascota.
export const FILA_COLITA = 2;

// Columnas mínimas entre la ayuda y el número de paso.
const HUECO = 2;

function ayuda(ultimo: boolean) {
    return `enter ${ultimo ? "done" : "next"} · ← back · esc skip`;
}

// El pie, de `ancho` columnas: la ayuda si cabe junto al número de paso; si
// no, solo el número, o nada.
function pie(paso: number, total: number, ancho: number) {
    const texto = ayuda(paso === total);
    let cuenta = `${paso}/${total}`;
    const espacio = ancho - visibleWidth(texto) - visibleWidth(cuenta);
    if (espacio >= HUECO) {
        return { ayuda: texto, hueco: espacio, cuenta };
    }
    if (visibleWidth(cuenta) > ancho) {
        cuenta = "";
    }
    return { ayuda: "", hueco: ancho - visibleWidth(cuenta), cuenta };
}

// El globo de la mascota, con borde redondeado: el texto en un ancho de como
// mucho `anchoTexto` (o lo que dejen `columnas`), una línea en blanco y el
// pie. La primera columna es la colita (◀) hacia la mascota, a su izquierda.
// Ninguna línea supera `columnas`.
export function dibujarGlobo(
    texto: string,
    paso: number,
    total: number,
    columnas: number,
    pintar: Pintar,
    anchoTexto = ANCHO_TEXTO,
): string[] {
    // La colita, los dos bordes y un espacio a cada lado.
    const disponible = Math.min(anchoTexto, columnas - 5);
    if (disponible < 1) {
        return [];
    }
    const lineas = wrapTextWithAnsi(escapar(texto).replace(/\s+/g, " "), disponible);
    const ancho = Math.min(
        disponible,
        Math.max(
            ...lineas.map(visibleWidth),
            visibleWidth(ayuda(false)) + HUECO + visibleWidth(`${total}/${total}`),
        ),
    );
    const final = pie(paso, total, ancho);

    const borde = (texto: string) => pintar("borderAccent", texto);
    const fila = (contenido: string, medida: number) =>
        borde("│ ") + contenido + " ".repeat(Math.max(0, ancho - medida)) + borde(" │");
    const cuerpo = [
        borde(`╭${"─".repeat(ancho + 2)}╮`),
        ...lineas.map((linea) => fila(pintar("text", linea), visibleWidth(linea))),
        fila("", 0),
        fila(
            pintar("dim", final.ayuda) + " ".repeat(final.hueco) + pintar("dim", final.cuenta),
            ancho,
        ),
        borde(`╰${"─".repeat(ancho + 2)}╯`),
    ];
    return cuerpo.map((linea, i) => (i === FILA_COLITA ? borde("◀") : " ") + linea);
}
