import { visibleWidth } from "@earendil-works/pi-tui";
import { recortar } from "../../comun/texto.ts";
import { LOGO } from "./logo.ts";
import { PET } from "../../comun/pet.ts";

export interface Atajo {
    tecla: string;
    accion: string;
}

export interface Datos {
    version: string;
    atajos: Atajo[];
}

type Color = "accent" | "dim" | "muted";
export type Pintar = (color: Color, texto: string) => string;

// La mascota a la izquierda del logo.
const SEPARACION = 4;
const ARTE = juntar(PET, LOGO, SEPARACION);

// La línea entre el dibujo y el pie, el pie, y una línea de aire arriba y
// otra abajo: Pi deja una vacía sobre el editor.
const LINEAS_FIJAS = 4;

function anchoDe(lineas: string[]) {
    return Math.max(0, ...lineas.map(visibleWidth));
}

// Pone un bloque al lado del otro, centrados en vertical entre sí.
function juntar(izquierda: string[], derecha: string[], separacion: number) {
    const alto = Math.max(izquierda.length, derecha.length);
    const anchoIzquierda = anchoDe(izquierda);
    const anchoDerecha = anchoDe(derecha);
    const fila = (bloque: string[], i: number) =>
        bloque[i - Math.floor((alto - bloque.length) / 2)] ?? "";
    return Array.from({ length: alto }, (_, i) => {
        const a = fila(izquierda, i);
        const b = fila(derecha, i);
        return (
            a +
            " ".repeat(anchoIzquierda - visibleWidth(a) + separacion) +
            b +
            " ".repeat(anchoDerecha - visibleWidth(b))
        );
    });
}

// Muestra los atajos que quepan enteros.
function pie(datos: Datos, ancho: number, pintar: Pintar) {
    let linea = recortar(`v${datos.version}`, ancho, "final");
    let pintada = pintar("dim", linea);
    for (const { tecla, accion } of datos.atajos) {
        const siguiente = `${linea} · ${tecla} ${accion}`;
        if (visibleWidth(siguiente) > ancho) {
            break;
        }
        linea = siguiente;
        pintada +=
            pintar("muted", " · ") + pintar("dim", tecla) + pintar("muted", ` ${accion}`);
    }
    return { linea, pintada };
}

function centrar(texto: string, ancho: number) {
    const izquierda = Math.floor((ancho - visibleWidth(texto)) / 2);
    const derecha = ancho - visibleWidth(texto) - izquierda;
    return " ".repeat(izquierda) + texto + " ".repeat(derecha);
}

// Centrado en horizontal y en vertical. Pi falla si una línea supera el ancho
// de la terminal. `alto` son las líneas libres entre la barra superior y el
// editor: el resultado no las supera y deja arriba la mitad de las que sobran.
export function dibujarTarjeta(
    datos: Datos,
    ancho: number,
    alto: number,
    pintar: Pintar,
) {
    const contenido =
        anchoDe(ARTE) <= ancho && ARTE.length + LINEAS_FIJAS <= alto
            ? [
                  // Todas las líneas del dibujo miden lo mismo: al centrarlas
                  // no se desalinean.
                  ...ARTE.map((linea) => centrar(pintar("accent", linea), ancho)),
                  "",
                  centrar(pie(datos, ancho, pintar).pintada, ancho),
              ]
            : [
                  centrar(
                      pintar("accent", recortar(`qode v${datos.version}`, ancho, "final")),
                      ancho,
                  ),
              ];
    const arriba = Math.max(0, Math.floor((alto - contenido.length) / 2));
    return [...Array<string>(arriba).fill(""), ...contenido];
}
