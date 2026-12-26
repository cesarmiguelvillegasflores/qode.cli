import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { TECLA_LAZYGIT, TECLA_SESIONES, nombreDeTecla } from "../../shared/shortcuts.ts";
import { COLOR_NIVEL } from "../../shared/model.ts";
import type { Nivel } from "../../shared/model.ts";
import { COLOR_MODO } from "../../shared/mode.ts";
import type { Modo } from "../../shared/mode.ts";
import { escaparLinea, recortar } from "../../shared/text.ts";
import type { Zona } from "../../shared/zones.ts";
import { INTERIOR } from "./box.ts";
import type { Linea } from "./box.ts";
import type { Integracion } from "./integration.ts";
import { aLosLados } from "./list.ts";
import { textos } from "./texts.ts";

export interface Estado {
    // El nombre de su carpeta, y la ruta entera.
    proyecto: string;
    carpeta: string;
    rama?: string | undefined;
    modelo?: string | undefined;
    // Solo en modelos con razonamiento.
    nivel?: Nivel | undefined;
    modo: Modo;
    // El título de la sesión, vacío mientras no tenga.
    sesion: string;
    mcp: readonly Integracion[];
    plugins: readonly Integracion[];
}

// Cuánto se resume cuando falta alto, de menos a más.
export const DETALLES = ["completo", "soloProyecto"] as const;
export type Detalle = (typeof DETALLES)[number];

// `fila` cuenta desde la primera línea y `col`, desde el principio de ella.
export type ZonaDeEstado = Zona;

const SEPARADOR = " · ";
// Filas que puede ocupar cada lista de integraciones.
const FILAS_LISTA = 3;

// El signo distingue los estados también sin color.
const MARCAS: Record<Integracion["estado"], [signo: string, color: ThemeColor]> = {
    lista: ["●", "success"],
    conectando: ["◐", "warning"],
    caida: ["○", "error"],
};

/**
 * Las líneas del panel STATS, con cada etiqueta y su dato en la misma fila, y dónde
 * queda lo que null señala.
 */
export function dibujarEstado(estado: Estado, detalle: Detalle, theme: Theme) {
    const t = textos();
    const lineas: Linea[] = [];
    const zonas: ZonaDeEstado[] = [];

    const etiquetas = [t.proyecto, t.ruta, t.rama, t.modelo, t.modo, t.sesion, "MCP", "Plugins"];
    const sangria = Math.max(...etiquetas.map(visibleWidth)) + 2;
    const libre = INTERIOR - sangria;
    // Un dato puede seguir en más filas, sin repetir la etiqueta.
    const poner = (etiqueta: string, ...datos: Linea[]) =>
        lineas.push(...datos.map((dato, i) => theme.fg("muted", (i === 0 ? etiqueta : "").padEnd(sangria)) + dato));
    // Con flechas: un marco taparía las filas de al lado.
    const senalar = (id: string, dibujar: () => void) => {
        const fila = lineas.length;
        dibujar();
        zonas.push({ id, fila, col: 0, ancho: INTERIOR, alto: lineas.length - fila, borde: "flechas" });
    };

    poner(t.proyecto, theme.fg("text", theme.bold(recortar(escaparLinea(estado.proyecto), libre, "final"))));
    poner(t.ruta, theme.fg("text", recortar(escaparLinea(estado.carpeta), libre, "inicio")));
    // Con el atajo de lo que abre, a la derecha.
    const conAtajo = (etiqueta: string, dato: string, color: ThemeColor, tecla: string) => {
        const atajo = nombreDeTecla(tecla);
        const sitio = libre - visibleWidth(atajo) - 2;
        poner(etiqueta, theme.fg(color, recortar(dato, sitio, "final")));
        lineas.push(aLosLados(lineas.pop()!, theme.fg("muted", atajo)));
    };
    const { rama, sesion } = estado;
    if (rama !== undefined) {
        senalar("rama", () => conAtajo(t.rama, escaparLinea(rama), "text", TECLA_LAZYGIT));
    }
    // Si no cabe, se recorta el modelo: el nivel es lo que se cambia a menudo.
    const nivel = estado.modelo === undefined ? undefined : estado.nivel;
    const sitio = libre - (nivel ? SEPARADOR.length + nivel.length : 0);
    const modelo = recortar(estado.modelo === undefined ? t.sinModelo : escaparLinea(estado.modelo), sitio, "final");
    poner(
        t.modelo,
        theme.fg(estado.modelo === undefined ? "dim" : "text", modelo) +
            (nivel ? theme.fg("dim", SEPARADOR) + theme.fg(COLOR_NIVEL[nivel], nivel) : ""),
    );
    poner(t.modo, theme.fg(COLOR_MODO[estado.modo], estado.modo));
    senalar("sesion", () =>
        conAtajo(t.sesion, escaparLinea(sesion) || t.sesionNueva, sesion === "" ? "dim" : "text", TECLA_SESIONES),
    );
    if (detalle === "completo") {
        senalar("integraciones", () => {
            poner("MCP", ...dibujarLista(estado.mcp, libre, theme));
            poner("Plugins", ...dibujarLista(estado.plugins, libre, theme));
        });
    }
    return { lineas, zonas };
}

// «● docs  ◐ sentry», en las filas que haga falta. Si no caben todas en
// `FILAS_LISTA`, la última dice cuántas quedan.
function dibujarLista(lista: readonly Integracion[], ancho: number, theme: Theme): Linea[] {
    const t = textos();
    if (lista.length === 0) {
        return [theme.fg("dim", t.ninguna)];
    }
    return repartir(lista, ancho).map(({ elementos, ocultas }) =>
        [
            ...elementos.map(({ nombre, estado }) => {
                const [signo, color] = MARCAS[estado];
                return `${theme.fg(color, signo)} ${theme.fg("text", nombre)}`;
            }),
            ...(ocultas > 0 ? [theme.fg("dim", t.otras(ocultas))] : []),
        ].join("  "),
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
