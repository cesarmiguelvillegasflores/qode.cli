import { visibleWidth } from "@earendil-works/pi-tui";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import { ANCHO_PET, PET } from "./pet.ts";

export interface Atajo {
    tecla: string;
    accion: string;
}

export interface Datos {
    version: string;
    proveedor?: string | undefined;
    modelo?: string | undefined;
    carpeta: string;
    rama?: string | undefined;
    atajos: Atajo[];
}

type Color = "accent" | "borderMuted" | "dim" | "muted" | "text";
export type Pintar = (color: Color, texto: string) => string;

const MARCO = 6; // Bordes y dos espacios a cada lado.
const SEPARACION = 3;
const ANCHO_ETIQUETA = 10;
const MINIMO_CON_PET = 50;
const MINIMO_CON_MARCO = 24;

function titulo(version: string, ancho: number, pintar: Pintar) {
    const nombre = recortar("qode", ancho, "final");
    const resto = recortar(` v${version}`, ancho - visibleWidth(nombre), "final");
    return pintar("accent", nombre) + pintar("dim", resto);
}

function fila(
    etiqueta: string,
    valor: string,
    ancho: number,
    pintar: Pintar,
    desde: "inicio" | "final" = "final",
) {
    return (
        pintar("muted", etiqueta.padEnd(ANCHO_ETIQUETA)) +
        pintar("text", recortar(escaparLinea(valor), ancho - ANCHO_ETIQUETA, desde))
    );
}

// Muestra los atajos que quepan enteros.
function lineaAtajos(atajos: Atajo[], ancho: number, pintar: Pintar) {
    let linea = "";
    for (const { tecla, accion } of atajos) {
        const siguiente =
            (linea && linea + pintar("muted", " · ")) +
            pintar("dim", tecla) +
            pintar("muted", ` ${accion}`);
        if (visibleWidth(siguiente) > ancho) {
            break;
        }
        linea = siguiente;
    }
    return linea;
}

// Pi falla si una línea supera el ancho de la terminal.
export function dibujarTarjeta(datos: Datos, ancho: number, pintar: Pintar) {
    if (ancho < MINIMO_CON_MARCO) {
        return [titulo(datos.version, ancho, pintar)];
    }

    const conPet = ancho >= MINIMO_CON_PET;
    const hueco = ancho - MARCO - (conPet ? ANCHO_PET + SEPARACION : 0);

    const lineas = [titulo(datos.version, hueco, pintar)];
    if (datos.proveedor) {
        lineas.push(fila("Provider", datos.proveedor, hueco, pintar));
    }
    lineas.push(fila("Model", datos.modelo ?? "none · use /login", hueco, pintar));
    // De una carpeta larga importa más el final.
    lineas.push(fila("Folder", datos.carpeta, hueco, pintar, "inicio"));
    if (datos.rama) {
        lineas.push(fila("Branch", datos.rama, hueco, pintar));
    }
    do {
        lineas.push("");
    } while (conPet && lineas.length < PET.length - 1);
    lineas.push(lineaAtajos(datos.atajos, hueco, pintar));

    const contenido = conPet
        ? lineas.map(
              (linea, i) =>
                  pintar("accent", PET[i] ?? " ".repeat(ANCHO_PET)) +
                  " ".repeat(SEPARACION) +
                  linea,
          )
        : lineas;
    const interior = Math.max(...contenido.map(visibleWidth));
    const borde = "─".repeat(interior + MARCO - 2);
    const lado = pintar("borderMuted", "│");

    return [
        pintar("borderMuted", `╭${borde}╮`),
        ...contenido.map(
            (linea) =>
                `${lado}  ${linea}${" ".repeat(interior - visibleWidth(linea))}  ${lado}`,
        ),
        pintar("borderMuted", `╰${borde}╯`),
    ];
}
