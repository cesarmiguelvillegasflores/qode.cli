import { visibleWidth } from "@earendil-works/pi-tui";
import { recortar } from "../../comun/texto.ts";
import { LOGO } from "./logo.ts";
import { ANCHO_PET, PET } from "../../comun/pet.ts";
import type { EstadoTarjeta, Zona } from "../../comun/zonas.ts";

export interface Atajo {
    // Lo señala en las zonas: la acción que se ve cambia con el idioma.
    id: string;
    tecla: string;
    accion: string;
}

export interface Datos {
    version: string;
    atajos: Atajo[];
    // Mientras la guía la tiene fuera, la mascota no se dibuja (src/comun/zonas.ts).
    mascota?: EstadoTarjeta;
}

type Color = "accent" | "dim" | "muted";
export type Pintar = (color: Color, texto: string) => string;

// La mascota a la izquierda del logo.
const SEPARACION = 4;
const ARTE = juntar(PET, LOGO, SEPARACION);
// La misma disposición con el hueco de la mascota.
const ARTE_SIN_MASCOTA = juntar(
    PET.map((linea) => " ".repeat(visibleWidth(linea))),
    LOGO,
    SEPARACION,
);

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

// Muestra los atajos que quepan enteros. `zonas` da la columna de cada uno
// dentro del pie.
function pie(datos: Datos, ancho: number, pintar: Pintar) {
    let linea = recortar(`v${datos.version}`, ancho, "final");
    let pintada = pintar("dim", linea);
    const zonas: Zona[] = [];
    for (const { id, tecla, accion } of datos.atajos) {
        const siguiente = `${linea} · ${tecla} ${accion}`;
        if (visibleWidth(siguiente) > ancho) {
            break;
        }
        const col = visibleWidth(linea) + visibleWidth(" · ");
        zonas.push({
            id: `atajo:${id}`,
            fila: 0,
            col,
            ancho: visibleWidth(siguiente) - col,
            alto: 1,
        });
        linea = siguiente;
        pintada +=
            pintar("muted", " · ") + pintar("dim", tecla) + pintar("muted", ` ${accion}`);
    }
    return { linea, pintada, zonas };
}

function margenCentrado(texto: string, ancho: number) {
    return Math.floor((ancho - visibleWidth(texto)) / 2);
}

function centrar(texto: string, ancho: number) {
    const izquierda = margenCentrado(texto, ancho);
    const derecha = ancho - visibleWidth(texto) - izquierda;
    return " ".repeat(izquierda) + texto + " ".repeat(derecha);
}

// Centrado en horizontal y en vertical. Pi falla si una línea supera el ancho
// de la terminal. `alto` son las líneas libres entre la barra superior y el
// editor: el resultado no las supera y deja arriba la mitad de las que sobran.
// Las zonas (la mascota, el logo y cada atajo) tienen la fila dentro de esas
// líneas, y no dependen de si la mascota está o no: si cabe se decide siempre
// con la tarjeta completa.
function componer(datos: Datos, ancho: number, alto: number, pintar: Pintar) {
    if (anchoDe(ARTE) > ancho || ARTE.length + LINEAS_FIJAS > alto) {
        const contenido = [
            centrar(
                pintar("accent", recortar(`qode.cli v${datos.version}`, ancho, "final")),
                ancho,
            ),
        ];
        return { lineas: conAire(contenido, alto), zonas: [] };
    }

    const { linea, pintada, zonas: atajos } = pie(datos, ancho, pintar);
    const estado = datos.mascota ?? "completa";
    // Todas las líneas de cada dibujo miden lo mismo: al centrarlas no se
    // desalinean. Los tres miden lo mismo de alto, así que el pie no se mueve.
    const arte =
        estado === "completa" ? ARTE : estado === "sin-mascota" ? ARTE_SIN_MASCOTA : LOGO;
    const contenido = [
        ...arte.map((l) => centrar(pintar("accent", l), ancho)),
        "",
        centrar(pintada, ancho),
    ];
    const arriba = aireArriba(contenido, alto);
    const izquierdaPie = margenCentrado(linea, ancho);
    const filaPie = arriba + ARTE.length + 1;
    const zonas: Zona[] = [
        // Donde está la mascota en la tarjeta completa: adonde vuelve.
        {
            id: "mascota",
            fila: arriba + Math.floor((ARTE.length - PET.length) / 2),
            col: margenCentrado(ARTE[0] ?? "", ancho),
            ancho: ANCHO_PET,
            alto: PET.length,
        },
        // Donde queda «qode» solo y centrado, durante el recorrido.
        {
            id: "logo",
            fila: arriba + Math.floor((ARTE.length - LOGO.length) / 2),
            col: margenCentrado(LOGO[0] ?? "", ancho),
            ancho: anchoDe(LOGO),
            alto: LOGO.length,
        },
        ...atajos.map((zona) => ({ ...zona, fila: filaPie, col: zona.col + izquierdaPie })),
    ];
    return { lineas: conAire(contenido, alto), zonas };
}

function aireArriba(contenido: string[], alto: number) {
    return Math.max(0, Math.floor((alto - contenido.length) / 2));
}

function conAire(contenido: string[], alto: number) {
    return [...Array<string>(aireArriba(contenido, alto)).fill(""), ...contenido];
}

export function dibujarTarjeta(
    datos: Datos,
    ancho: number,
    alto: number,
    pintar: Pintar,
) {
    return componer(datos, ancho, alto, pintar).lineas;
}

export function zonasDeTarjeta(datos: Datos, ancho: number, alto: number) {
    return componer(datos, ancho, alto, (_color, texto) => texto).zonas;
}
