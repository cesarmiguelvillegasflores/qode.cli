import { visibleWidth } from "@earendil-works/pi-tui";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import type { Zona } from "../../comun/zonas.ts";
import type { Cambio } from "./git.ts";
import { textos } from "./textos.ts";

export interface Datos {
    carpeta: string;
    rama?: string | undefined;
    cambio?: Cambio | undefined;
    modelo?: string | undefined;
    // Solo en modelos con razonamiento.
    nivel?: string | undefined;
}

type Color =
    | "accent"
    | "dim"
    | "muted"
    | "text"
    | "toolDiffAdded"
    | "toolDiffRemoved";
export type Pintar = (color: Color, texto: string) => string;

type Parte = [Color, string];

// Nombre de cada segmento en las zonas que la barra publica para la guía.
export type IdSegmento = "qode" | "carpeta" | "rama" | "cambio" | "modelo";

interface Segmento {
    id: IdSegmento;
    partes: Parte[];
    // Parte que puede recortarse por el inicio: de una ruta importa el final.
    recortable?: number;
    // Al faltar sitio se quitan primero los de número más alto.
    prescindible: number;
}

const NOMBRE = "qode.cli";
const MARGEN = " ";
const SEPARADOR = " · ";
const MINIMO_RECORTADO = 12;

function medir(segmentos: Segmento[]) {
    const partes = segmentos.flatMap(({ partes }) => partes);
    return (
        partes.reduce((total, [, texto]) => total + visibleWidth(texto), 0) +
        Math.max(0, segmentos.length - 1) * visibleWidth(SEPARADOR)
    );
}

function segmentoCambio({ ruta, agregadas, borradas }: Cambio): Segmento {
    const partes: Parte[] = [["text", escaparLinea(ruta)]];
    if (agregadas !== undefined) {
        partes.push(["toolDiffAdded", ` +${agregadas}`]);
    }
    if (borradas !== undefined) {
        partes.push(["toolDiffRemoved", ` -${borradas}`]);
    }
    return { id: "cambio", partes, recortable: 0, prescindible: 4 };
}

function armar(datos: Datos): Segmento[] {
    const modelo: Parte[] = datos.modelo
        ? [["text", escaparLinea(datos.modelo)]]
        : [["dim", textos().sinModelo]];
    if (datos.modelo && datos.nivel) {
        modelo.push(["muted", ` ${escaparLinea(datos.nivel)}`]);
    }

    return [
        { id: "qode", partes: [["accent", NOMBRE]], prescindible: 0 },
        {
            id: "carpeta",
            partes: [["text", escaparLinea(datos.carpeta)]],
            recortable: 0,
            prescindible: 2,
        },
        ...(datos.rama
            ? [
                  {
                      id: "rama",
                      partes: [["muted", escaparLinea(datos.rama)]],
                      prescindible: 3,
                  } satisfies Segmento,
              ]
            : []),
        ...(datos.cambio ? [segmentoCambio(datos.cambio)] : []),
        { id: "modelo", partes: modelo, prescindible: 1 },
    ];
}

// Acorta las rutas, en el orden en que aparecen, sin bajar de un mínimo.
function acortar(segmentos: Segmento[], disponible: number) {
    const copia = segmentos.map((s) => ({
        ...s,
        partes: s.partes.map(([color, texto]): Parte => [color, texto]),
    }));
    for (const { partes, recortable } of copia) {
        const exceso = medir(copia) - disponible;
        const parte = recortable === undefined ? undefined : partes[recortable];
        if (exceso <= 0) {
            break;
        }
        if (parte) {
            const actual = visibleWidth(parte[1]);
            const nuevo = Math.max(MINIMO_RECORTADO, actual - exceso);
            parte[1] = recortar(parte[1], Math.min(actual, nuevo), "inicio");
        }
    }
    return copia;
}

// Los segmentos que caben en `disponible` columnas, o undefined si ni
// siquiera cabe «qode». Se quitan segmentos solo si acortar las rutas no basta.
function distribuir(datos: Datos, disponible: number): Segmento[] | undefined {
    let segmentos = armar(datos);
    let acortados = acortar(segmentos, disponible);
    while (medir(acortados) > disponible && segmentos.length > 1) {
        const peor = Math.max(...segmentos.map((s) => s.prescindible));
        segmentos = segmentos.filter((s) => s.prescindible !== peor);
        acortados = acortar(segmentos, disponible);
    }
    return medir(acortados) > disponible ? undefined : acortados;
}

// Pi falla si una línea supera el ancho de la terminal.
export function dibujarLinea(datos: Datos, ancho: number, pintar: Pintar) {
    const disponible = ancho - visibleWidth(MARGEN);
    if (disponible < 1) {
        return "";
    }
    const segmentos = distribuir(datos, disponible);
    // Solo queda «qode» y ni siquiera cabe.
    if (!segmentos) {
        return MARGEN + pintar("accent", recortar(NOMBRE, disponible, "final"));
    }
    return (
        MARGEN +
        segmentos
            .map(({ partes }) =>
                partes.map(([color, texto]) => pintar(color, texto)).join(""),
            )
            .join(pintar("dim", SEPARADOR))
    );
}

// Dónde queda cada segmento visible de la línea, en la fila 0.
export function zonasDeLinea(datos: Datos, ancho: number): Zona[] {
    const disponible = ancho - visibleWidth(MARGEN);
    const segmentos = disponible < 1 ? [] : (distribuir(datos, disponible) ?? []);
    const zonas: Zona[] = [];
    let col = visibleWidth(MARGEN);
    for (const segmento of segmentos) {
        const anchoSegmento = medir([segmento]);
        zonas.push({ id: segmento.id, fila: 0, col, ancho: anchoSegmento, alto: 1 });
        col += anchoSegmento + visibleWidth(SEPARADOR);
    }
    return zonas;
}
