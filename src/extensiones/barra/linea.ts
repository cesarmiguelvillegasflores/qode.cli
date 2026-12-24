import { visibleWidth } from "@earendil-works/pi-tui";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import type { Zona } from "../../comun/zonas.ts";
import type { Cambio } from "./git.ts";
import { textos } from "./textos.ts";
import type { Uso, Ventana } from "./uso.ts";

// Lo que se lleva consumido, a la derecha de la barra.
export interface Consumo {
    // Porcentaje de la ventana de contexto, o null si aún no se conoce.
    contexto: number | null;
    costo: number;
    uso?: Uso | undefined;
    // Momento con el que se calcula cuánto falta para cada reinicio.
    ahora: number;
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

type Token =
    | "accent"
    | "dim"
    | "muted"
    | "text"
    | "scrollbarTrack"
    | "toolDiffAdded"
    | "toolDiffRemoved";
// Un número es un punto del degradado de las barras, de 0 (vacío) a 1 (lleno).
export type Color = Token | number;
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
const CELDA = "■";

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

export function formatearCosto(costo: number) {
    return `$${costo.toFixed(costo < 10 ? 3 : 2)}`;
}

/** «45m», «2h13m» o «3d4h»: lo que falta para que se reinicie una ventana. */
export function formatearRestante(ms: number) {
    const minutos = Math.max(0, Math.ceil(ms / 60_000));
    if (minutos < 60) return `${minutos}m`;
    const horas = Math.floor(minutos / 60);
    if (horas < 24) return `${horas}h${String(minutos % 60).padStart(2, "0")}m`;
    return `${Math.floor(horas / 24)}d${horas % 24}h`;
}

const ACOTAR = (n: number) => Math.min(1, Math.max(0, n));

// «ctx ■■■■■■■■ 72%»: cada celda llena lleva el color de su punto del
// degradado, y el número el del punto al que llega. En compacto, sin celdas.
function medidor(nombre: string, porcentaje: number, compacto: boolean): Parte[] {
    const partes: Parte[] = [["dim", `${nombre} `]];
    if (!compacto) {
        const llenas = celdasLlenas(porcentaje);
        for (let i = 0; i < CELDAS; i++) {
            partes.push(i < llenas ? [(i + 0.5) / CELDAS, CELDA] : ["scrollbarTrack", CELDA]);
        }
        partes.push(["dim", " "]);
    }
    partes.push([ACOTAR(porcentaje / 100), `${Math.round(porcentaje)}%`]);
    if (porcentaje >= 90) {
        partes.push([1, "⚠"]);
    }
    return partes;
}

function medidorDeVentana(ventana: Ventana, ahora: number, compacto: boolean): Parte[] {
    const partes = medidor(ventana.nombre ?? textos().uso, ventana.porcentaje, compacto);
    if (!compacto && ventana.reinicio !== undefined && ventana.reinicio > ahora) {
        partes.push(["dim", ` ${formatearRestante(ventana.reinicio - ahora)}`]);
    }
    return partes;
}

function segmentosConsumo({ contexto, costo, uso, ahora }: Consumo, compacto: boolean): Segmento[] {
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
    if (uso && "ventanas" in uso && uso.ventanas.length) {
        // Todas las ventanas forman un solo segmento: se quitan juntas.
        const partes = uso.ventanas.flatMap((ventana, i) => [
            ...(i ? [["dim", SEPARADOR_DERECHA] as Parte] : []),
            ...medidorDeVentana(ventana, ahora, compacto),
        ]);
        segmentos.push({ id: "uso", partes, prescindible: 2.5, derecha: true });
    } else if (uso && "gastado" in uso) {
        segmentos.push({
            id: "uso",
            partes: [["dim", `${t.uso} `], ["text", formatearCosto(uso.gastado)]],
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

// Las barras valen más que el archivo, pero menos que el resto.
const ANTES_QUE_LAS_BARRAS = 4;

// Los segmentos que caben en `disponible` columnas, o undefined si ni
// siquiera cabe «qode». Primero se acortan las rutas, luego se quita el
// archivo, después las barras del consumo y, si no basta, más segmentos.
function distribuir(datos: Datos, disponible: number): Segmento[] | undefined {
    let completos = armar(datos, false);
    let acortadosCompletos = acortar(completos, disponible);
    while (
        medir(acortadosCompletos) > disponible &&
        completos.some((s) => s.prescindible >= ANTES_QUE_LAS_BARRAS)
    ) {
        completos = completos.filter((s) => s.prescindible < ANTES_QUE_LAS_BARRAS);
        acortadosCompletos = acortar(completos, disponible);
    }
    if (medir(acortadosCompletos) <= disponible) {
        return acortadosCompletos;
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
