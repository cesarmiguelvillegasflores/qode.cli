import { visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { formatearCosto, formatearTiempo, formatearTokens } from "../../comun/formato.ts";
import { ANCHO_PET, PET } from "../../comun/pet.ts";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import type { Actividad } from "./datos.ts";
import { textos } from "./textos.ts";

export interface Resumen extends Actividad {
    // Lo que estuvo abierto qode.cli, en milisegundos.
    duracion: number;
    modelo?: string | undefined;
    carpeta: string;
    rama?: string | undefined;
    // Sin él, la sesión no se guardó.
    comando?: string | undefined;
}

export type Pintar = (color: "logo" | "etiqueta" | "valor", texto: string) => string;

const SEPARACION = 4;
const TRAS_ETIQUETA = 2;
const PUNTO = " · ";
// Con menos sitio a la derecha de null, los datos van debajo.
const MINIMO_AL_LADO = 42;
// Con menos sitio para la carpeta, se recorta la fila entera.
const MINIMO_CARPETA = 8;

interface Fila {
    etiqueta: string;
    // El valor, sin pintar, en las columnas que hay.
    valor: (sitio: number) => string;
}

const alFinal = (texto: string) => (sitio: number) => recortar(texto, sitio, "final");

// De una ruta importa el final, y la rama se conserva entera mientras quepa.
function carpetaYRama(carpeta: string, rama: string | undefined) {
    const ruta = escaparLinea(carpeta);
    const resto = rama === undefined ? "" : PUNTO + escaparLinea(rama);
    return (sitio: number) => {
        const paraRuta = sitio - visibleWidth(resto);
        return paraRuta < Math.min(MINIMO_CARPETA, visibleWidth(ruta))
            ? recortar(ruta + resto, sitio, "final")
            : recortar(ruta, paraRuta, "inicio") + resto;
    };
}

function filasDe(resumen: Resumen): Fila[] {
    const t = textos();
    const { titulo, duracion, mensajes, herramientas, modelo, consumo, carpeta, rama } = resumen;
    const tokens = `↑${formatearTokens(consumo.entrada)} ↓${formatearTokens(consumo.salida)}`;
    return [
        ...(titulo ? [{ etiqueta: t.sesion, valor: alFinal(escaparLinea(titulo)) }] : []),
        { etiqueta: t.duracion, valor: alFinal(formatearTiempo(duracion)) },
        {
            etiqueta: t.actividad,
            valor: alFinal(t.mensajes(mensajes) + PUNTO + t.herramientas(herramientas)),
        },
        ...(modelo
            ? [
                  {
                      etiqueta: t.modelo,
                      valor: alFinal(
                          [escaparLinea(modelo), formatearCosto(consumo.costo), tokens].join(PUNTO),
                      ),
                  },
              ]
            : []),
        { etiqueta: t.carpeta, valor: carpetaYRama(carpeta, rama) },
    ];
}

function textoDeNull(resumen: Resumen | undefined, ancho: number, pintar: Pintar) {
    const gracias = wrapTextWithAnsi(textos().gracias, ancho).map((l) => pintar("logo", l));
    if (!resumen) {
        return gracias;
    }
    const filas = filasDe(resumen);
    const anchoEtiqueta =
        Math.max(...filas.map(({ etiqueta }) => visibleWidth(etiqueta))) + TRAS_ETIQUETA;
    const datos = filas.map(({ etiqueta, valor }) => {
        const texto = valor(Math.max(0, ancho - anchoEtiqueta));
        const hueco = " ".repeat(anchoEtiqueta - visibleWidth(etiqueta));
        return pintar("etiqueta", etiqueta) + hueco + pintar("valor", texto);
    });
    return [...gracias, "", ...datos];
}

/**
 * null con la despedida y los datos de la sesión a su derecha, centrados entre
 * sí, o debajo si la terminal es estrecha. Sin resumen, solo la despedida. El
 * comando para retomarla va aparte, solo en su línea y sin recortar, para
 * copiarlo con un triple clic. Si supera `ancho`, la terminal lo parte: Pi ya
 * no dibuja.
 */
export function dibujarDespedida(resumen: Resumen | undefined, ancho: number, pintar: Pintar) {
    const mascota = PET.map((linea) => pintar("logo", linea));
    const alLado = ancho - ANCHO_PET - SEPARACION;
    let lineas: string[];
    if (alLado >= MINIMO_AL_LADO) {
        const texto = textoDeNull(resumen, alLado, pintar);
        const alto = Math.max(mascota.length, texto.length);
        const de = (bloque: string[], i: number) =>
            bloque[i - Math.floor((alto - bloque.length) / 2)] ?? "";
        lineas = Array.from({ length: alto }, (_, i) => {
            const derecha = de(texto, i);
            const izquierda = de(mascota, i) || " ".repeat(ANCHO_PET);
            return derecha ? izquierda + " ".repeat(SEPARACION) + derecha : izquierda;
        });
    } else {
        lineas = [
            ...(ancho >= ANCHO_PET ? [...mascota, ""] : []),
            ...textoDeNull(resumen, Math.max(1, ancho), pintar),
        ];
    }
    const comando = resumen?.comando
        ? ["", pintar("etiqueta", textos().retomar), resumen.comando]
        : [];
    return ["", ...lineas, ...comando, ""];
}
