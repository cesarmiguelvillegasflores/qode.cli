import { visibleWidth } from "@earendil-works/pi-tui";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import type { Cambio } from "./git.ts";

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

interface Segmento {
    partes: Parte[];
    // Parte que puede recortarse por el inicio: de una ruta importa el final.
    recortable?: number;
    // Al faltar sitio se quitan primero los de número más alto.
    prescindible: number;
}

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
    return { partes, recortable: 0, prescindible: 4 };
}

function armar(datos: Datos): Segmento[] {
    const modelo: Parte[] = datos.modelo
        ? [["text", escaparLinea(datos.modelo)]]
        : [["dim", "no model"]];
    if (datos.modelo && datos.nivel) {
        modelo.push(["muted", ` ${escaparLinea(datos.nivel)}`]);
    }

    return [
        { partes: [["accent", "qode"]], prescindible: 0 },
        {
            partes: [["text", escaparLinea(datos.carpeta)]],
            recortable: 0,
            prescindible: 2,
        },
        ...(datos.rama
            ? [{ partes: [["muted", escaparLinea(datos.rama)]] as Parte[], prescindible: 3 }]
            : []),
        ...(datos.cambio ? [segmentoCambio(datos.cambio)] : []),
        { partes: modelo, prescindible: 1 },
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

// Pi falla si una línea supera el ancho de la terminal.
export function dibujarLinea(datos: Datos, ancho: number, pintar: Pintar) {
    const disponible = ancho - visibleWidth(MARGEN);
    if (disponible < 1) {
        return "";
    }
    // Se quitan segmentos solo si acortar las rutas no basta.
    let segmentos = armar(datos);
    let acortados = acortar(segmentos, disponible);
    while (medir(acortados) > disponible && segmentos.length > 1) {
        const peor = Math.max(...segmentos.map((s) => s.prescindible));
        segmentos = segmentos.filter((s) => s.prescindible !== peor);
        acortados = acortar(segmentos, disponible);
    }
    segmentos = acortados;

    const linea = segmentos
        .map(({ partes }) =>
            partes.map(([color, texto]) => pintar(color, texto)).join(""),
        )
        .join(pintar("dim", SEPARADOR));
    // Solo queda «qode» y ni siquiera cabe.
    return medir(segmentos) > disponible
        ? MARGEN + pintar("accent", recortar("qode", disponible, "final"))
        : MARGEN + linea;
}
