import { visibleWidth } from "@earendil-works/pi-tui";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import type { Zona } from "../../comun/zonas.ts";
import type { Cambio } from "./git.ts";
import { textos } from "./textos.ts";
import type { Uso } from "./uso.ts";

// Lo que se lleva consumido, a la derecha de la barra.
export interface Consumo {
    // Porcentaje de la ventana de contexto, o null si aún no se conoce.
    contexto: number | null;
    costo: number;
    uso?: Uso | undefined;
}

export interface Datos {
    carpeta: string;
    rama?: string | undefined;
    cambio?: Cambio | undefined;
    modelo?: string | undefined;
    // Solo en modelos con razonamiento.
    nivel?: string | undefined;
    consumo?: Consumo | undefined;
}

type Color =
    | "accent"
    | "dim"
    | "muted"
    | "text"
    | "warning"
    | "error"
    | "toolDiffAdded"
    | "toolDiffRemoved";
export type Pintar = (color: Color, texto: string) => string;

type Parte = [Color, string];

// Nombre de cada segmento en las zonas que la barra publica para la guía.
export type IdSegmento =
    | "qode"
    | "carpeta"
    | "rama"
    | "cambio"
    | "modelo"
    | "contexto"
    | "costo"
    | "uso";

interface Segmento {
    id: IdSegmento;
    partes: Parte[];
    // Parte que puede recortarse por el inicio: de una ruta importa el final.
    recortable?: number;
    // Al faltar sitio se quitan primero los de número más alto.
    prescindible: number;
    // Va en el grupo alineado a la derecha.
    derecha?: boolean;
}

const NOMBRE = "qode.cli";
const MARGEN = " ";
const SEPARADOR = " · ";
const SEPARADOR_DERECHA = " ◇ ";
// Espacio mínimo entre lo de la izquierda y lo de la derecha.
const HUECO = 3;
const MINIMO_RECORTADO = 12;
const CELDAS = 8;

function medirGrupo(segmentos: Segmento[], separador: string) {
    const partes = segmentos.flatMap(({ partes }) => partes);
    return (
        partes.reduce((total, [, texto]) => total + visibleWidth(texto), 0) +
        Math.max(0, segmentos.length - 1) * visibleWidth(separador)
    );
}

function grupos(segmentos: Segmento[]) {
    return {
        izquierda: segmentos.filter((s) => !s.derecha),
        derecha: segmentos.filter((s) => s.derecha),
    };
}

function medir(segmentos: Segmento[]) {
    const { izquierda, derecha } = grupos(segmentos);
    const hueco = izquierda.length && derecha.length ? HUECO : 0;
    return medirGrupo(izquierda, SEPARADOR) + hueco + medirGrupo(derecha, SEPARADOR_DERECHA);
}

export function celdasLlenas(porcentaje: number) {
    const acotado = Math.min(100, Math.max(0, porcentaje));
    return Math.round((acotado / 100) * CELDAS);
}

// Avisa con color al acercarse al límite.
function colorDe(porcentaje: number): Color {
    if (porcentaje >= 90) return "error";
    if (porcentaje >= 70) return "warning";
    return "accent";
}

export function formatearCosto(costo: number) {
    return `$${costo.toFixed(costo < 10 ? 3 : 2)}`;
}

// «ctx ▱▱▱▱▱▱▱▱ 6%»; en compacto, sin la barra.
function medidor(nombre: string, porcentaje: number, compacto: boolean): Parte[] {
    const partes: Parte[] = [["dim", `${nombre} `]];
    if (!compacto) {
        const llenas = celdasLlenas(porcentaje);
        partes.push(
            [colorDe(porcentaje), "▰".repeat(llenas)],
            ["dim", `${"▱".repeat(CELDAS - llenas)} `],
        );
    }
    partes.push([porcentaje >= 70 ? colorDe(porcentaje) : "text", `${Math.round(porcentaje)}%`]);
    return partes;
}

function segmentosConsumo({ contexto, costo, uso }: Consumo, compacto: boolean): Segmento[] {
    const t = textos();
    const segmentos: Segmento[] = [
        {
            id: "contexto",
            partes:
                contexto === null
                    ? [["dim", `${t.contexto} `], ["muted", "?"]]
                    : medidor(t.contexto, contexto, compacto),
            prescindible: 1.5,
            derecha: true,
        },
        { id: "costo", partes: [["text", formatearCosto(costo)]], prescindible: 2.7, derecha: true },
    ];
    if (uso) {
        segmentos.push({
            id: "uso",
            partes:
                "porcentaje" in uso
                    ? medidor(t.uso, uso.porcentaje, compacto)
                    : [["dim", `${t.uso} `], ["text", formatearCosto(uso.gastado)]],
            prescindible: 2.5,
            derecha: true,
        });
    }
    return segmentos;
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

function armar(datos: Datos, compacto: boolean): Segmento[] {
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
        ...(datos.consumo ? segmentosConsumo(datos.consumo, compacto) : []),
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
// siquiera cabe «qode». Primero se acortan las rutas, luego se quitan las
// barras del consumo y, si no basta, se quitan segmentos.
function distribuir(datos: Datos, disponible: number): Segmento[] | undefined {
    const completos = acortar(armar(datos, false), disponible);
    if (medir(completos) <= disponible) {
        return completos;
    }
    let segmentos = armar(datos, true);
    let acortados = acortar(segmentos, disponible);
    while (medir(acortados) > disponible && segmentos.length > 1) {
        const peor = Math.max(...segmentos.map((s) => s.prescindible));
        segmentos = segmentos.filter((s) => s.prescindible !== peor);
        acortados = acortar(segmentos, disponible);
    }
    return medir(acortados) > disponible ? undefined : acortados;
}

// Con consumo se deja también un margen a la derecha.
function disponibleEn(datos: Datos, ancho: number) {
    return ancho - visibleWidth(MARGEN) * (datos.consumo ? 2 : 1);
}

function pintarGrupo(segmentos: Segmento[], separador: string, pintar: Pintar) {
    return segmentos
        .map(({ partes }) => partes.map(([color, texto]) => pintar(color, texto)).join(""))
        .join(pintar("dim", separador));
}

// Pi falla si una línea supera el ancho de la terminal.
export function dibujarLinea(datos: Datos, ancho: number, pintar: Pintar) {
    const disponible = disponibleEn(datos, ancho);
    if (disponible < 1) {
        return "";
    }
    const segmentos = distribuir(datos, disponible);
    // Solo queda «qode» y ni siquiera cabe.
    if (!segmentos) {
        return MARGEN + pintar("accent", recortar(NOMBRE, disponible, "final"));
    }
    const { izquierda, derecha } = grupos(segmentos);
    const linea = MARGEN + pintarGrupo(izquierda, SEPARADOR, pintar);
    if (!derecha.length) {
        return linea;
    }
    const hueco = disponible - medirGrupo(izquierda, SEPARADOR) - medirGrupo(derecha, SEPARADOR_DERECHA);
    return linea + " ".repeat(hueco) + pintarGrupo(derecha, SEPARADOR_DERECHA, pintar) + MARGEN;
}

// Dónde queda cada segmento visible de la línea, en la fila 0.
export function zonasDeLinea(datos: Datos, ancho: number): Zona[] {
    const disponible = disponibleEn(datos, ancho);
    const segmentos = disponible < 1 ? [] : (distribuir(datos, disponible) ?? []);
    const { izquierda, derecha } = grupos(segmentos);
    const zonas: Zona[] = [];
    const ubicar = (grupo: Segmento[], separador: string, desde: number) => {
        let col = desde;
        for (const segmento of grupo) {
            const anchoSegmento = medirGrupo([segmento], separador);
            zonas.push({ id: segmento.id, fila: 0, col, ancho: anchoSegmento, alto: 1 });
            col += anchoSegmento + visibleWidth(separador);
        }
    };
    const inicio = visibleWidth(MARGEN);
    ubicar(izquierda, SEPARADOR, inicio);
    ubicar(derecha, SEPARADOR_DERECHA, inicio + disponible - medirGrupo(derecha, SEPARADOR_DERECHA));
    return zonas;
}
