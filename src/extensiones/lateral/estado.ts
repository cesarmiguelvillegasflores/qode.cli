import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { TECLA_CAMBIOS, nombreDeTecla } from "../../comun/atajos.ts";
import { COLOR_NIVEL } from "../../comun/modelo.ts";
import type { Nivel } from "../../comun/modelo.ts";
import { COLOR_MODO } from "../../comun/modo.ts";
import type { Modo } from "../../comun/modo.ts";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import type { Zona } from "../../comun/zonas.ts";
import { INTERIOR } from "./caja.ts";
import type { Linea } from "./caja.ts";
import type { Integracion } from "./integracion.ts";
import { textos } from "./textos.ts";

export interface Estado {
    carpeta: string;
    rama?: string | undefined;
    modelo?: string | undefined;
    // Solo en modelos con razonamiento.
    nivel?: Nivel | undefined;
    modo: Modo;
    // undefined fuera de un repositorio o mientras se leen.
    cambios?: { archivos: number; mas: number; menos: number } | undefined;
    mcp: readonly Integracion[];
    plugins: readonly Integracion[];
}

// Cuánto se resume cuando falta alto, de menos a más.
export const DETALLES = ["completo", "sinIntegraciones", "soloProyecto"] as const;
export type Detalle = (typeof DETALLES)[number];

// `fila` cuenta desde la primera línea y `col`, desde el principio de ella.
export type ZonaDeEstado = Omit<Zona, "borde">;

const SANGRIA = " ";
const DISPONIBLE = INTERIOR - SANGRIA.length;
const SEPARADOR = " · ";
// Filas que puede ocupar cada lista de integraciones.
const FILAS_LISTA = 3;

// El signo distingue los estados también sin color.
const MARCAS: Record<Integracion["estado"], [signo: string, color: ThemeColor]> = {
    lista: ["●", "success"],
    conectando: ["◐", "warning"],
    caida: ["○", "error"],
};

/** Las líneas del panel de estado y dónde queda cada dato, para que null lo señale. */
export function dibujarEstado(estado: Estado, detalle: Detalle, theme: Theme) {
    const t = textos();
    const lineas: Linea[] = [];
    const zonas: ZonaDeEstado[] = [];

    const titulo = (texto: string) => lineas.push(theme.fg("muted", texto));
    const etiquetas = [t.rama, t.modelo, t.modo];
    const sangriaDato = SANGRIA.length + Math.max(...etiquetas.map(visibleWidth)) + 2;
    const libre = INTERIOR - sangriaDato;
    const etiqueta = (texto: string) => theme.fg("muted", SANGRIA + texto.padEnd(sangriaDato - SANGRIA.length));
    // En la línea que se va a añadir.
    const zona = (id: string, col: number, ancho: number) =>
        zonas.push({ id, fila: lineas.length, col, ancho, alto: 1 });

    titulo(t.proyecto);
    const carpeta = recortar(escaparLinea(estado.carpeta), DISPONIBLE, "inicio");
    zona("carpeta", SANGRIA.length, visibleWidth(carpeta));
    lineas.push(SANGRIA + theme.fg("text", theme.bold(carpeta)));
    if (estado.rama !== undefined) {
        const rama = recortar(escaparLinea(estado.rama), libre, "final");
        zona("rama", SANGRIA.length, sangriaDato - SANGRIA.length + visibleWidth(rama));
        lineas.push(etiqueta(t.rama) + theme.fg("text", rama));
    }
    // Si no cabe, se recorta el modelo: el nivel es lo que se cambia a menudo.
    const nivel = estado.modelo === undefined ? undefined : estado.nivel;
    const sitio = libre - (nivel ? SEPARADOR.length + nivel.length : 0);
    const modelo = recortar(estado.modelo === undefined ? t.sinModelo : escaparLinea(estado.modelo), sitio, "final");
    zona("modelo", SANGRIA.length, sangriaDato - SANGRIA.length + visibleWidth(modelo));
    if (nivel) {
        zona("razonamiento", sangriaDato + visibleWidth(modelo) + SEPARADOR.length, nivel.length);
    }
    lineas.push(
        etiqueta(t.modelo) +
            theme.fg(estado.modelo === undefined ? "dim" : "text", modelo) +
            (nivel ? theme.fg("dim", SEPARADOR) + theme.fg(COLOR_NIVEL[nivel], nivel) : ""),
    );
    lineas.push(etiqueta(t.modo) + theme.fg(COLOR_MODO[estado.modo], estado.modo));

    // Un bloque entero, con su título.
    const seccion = (id: string, texto: string, contenido: Linea[]) => {
        lineas.push("");
        zonas.push({ id, fila: lineas.length, col: 0, ancho: INTERIOR, alto: contenido.length + 1 });
        titulo(texto);
        lineas.push(...contenido.map((linea) => SANGRIA + linea));
    };
    if (estado.cambios && detalle !== "soloProyecto") {
        seccion("cambios", t.cambios, dibujarCambios(estado.cambios, theme));
    }
    if (detalle === "completo") {
        const listas = [["MCP", estado.mcp], ["Plugins", estado.plugins]] as const;
        seccion(
            "integraciones",
            t.integraciones,
            listas.flatMap(([nombre, lista]) => dibujarLista(nombre, lista, theme)),
        );
    }
    return { lineas, zonas };
}

function dibujarCambios({ archivos, mas, menos }: NonNullable<Estado["cambios"]>, theme: Theme): Linea[] {
    const t = textos();
    if (archivos === 0) {
        return [theme.fg("dim", t.sinCambios)];
    }
    return [
        theme.fg("text", t.archivos(archivos)) +
            theme.fg("dim", SEPARADOR) +
            theme.fg("toolDiffAdded", `+${mas}`) +
            " " +
            theme.fg("toolDiffRemoved", `-${menos}`),
        theme.fg("dim", `/qode:changes${SEPARADOR}${nombreDeTecla(TECLA_CAMBIOS)}`),
    ];
}

const ETIQUETA_LISTA = 9;

// «MCP      ● docs  ◐ sentry», en las filas que haga falta. Si no caben todas en
// `FILAS_LISTA`, la última dice cuántas quedan.
function dibujarLista(nombre: string, lista: readonly Integracion[], theme: Theme): Linea[] {
    const t = textos();
    const ancho = DISPONIBLE - ETIQUETA_LISTA;
    const filas = repartir(lista, ancho);
    const contenido = filas.map(({ elementos, ocultas }) =>
        [
            ...elementos.map(({ nombre: suyo, estado }) => {
                const [signo, color] = MARCAS[estado];
                return `${theme.fg(color, signo)} ${theme.fg("text", suyo)}`;
            }),
            ...(ocultas > 0 ? [theme.fg("dim", t.otras(ocultas))] : []),
        ].join("  "),
    );
    if (contenido.length === 0) {
        contenido.push(theme.fg("dim", t.ninguna));
    }
    return contenido.map(
        (linea, i) => theme.fg("muted", (i === 0 ? nombre : "").padEnd(ETIQUETA_LISTA)) + linea,
    );
}

interface FilaLista {
    elementos: Integracion[];
    ocultas: number;
}

function repartir(lista: readonly Integracion[], ancho: number): FilaLista[] {
    const mide = ({ nombre }: Integracion) => visibleWidth(nombre) + 2;
    const filas: FilaLista[] = [];
    let ocupado = 0;
    for (const [i, original] of lista.entries()) {
        const elemento = { ...original, nombre: recortar(escaparLinea(original.nombre), ancho - 2, "final") };
        const fila = filas.at(-1);
        if (fila && ocupado + 2 + mide(elemento) <= ancho) {
            fila.elementos.push(elemento);
            ocupado += 2 + mide(elemento);
        } else if (filas.length < FILAS_LISTA) {
            filas.push({ elementos: [elemento], ocultas: 0 });
            ocupado = mide(elemento);
        } else {
            // El aviso necesita sitio: quita los que haga falta de la última fila.
            fila!.ocultas = lista.length - i;
            while (ocupado + 2 + visibleWidth(textos().otras(fila!.ocultas)) > ancho && fila!.elementos.length > 0) {
                ocupado -= mide(fila!.elementos.pop()!) + 2;
                fila!.ocultas++;
            }
            break;
        }
    }
    return filas;
}
