import { join } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { Input, fuzzyFilter, visibleWidth } from "@earendil-works/pi-tui";
import type { Arbol, Archivo, Cambios } from "../../comun/cambios.ts";
import { desplazar } from "../../comun/filas.ts";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import { ajustar, aLosLados, pintarCuenta, pintarTipo } from "./linea.ts";
import { textos } from "./textos.ts";

// La búsqueda y una separación.
const FILAS_ARRIBA = 2;
// La marca del elegido, la letra del cambio y un espacio detrás de cada una.
const SANGRIA = 4;

export interface Elegible {
    archivo: Archivo;
    // Los de su worktree.
    cambios: Cambios;
    // Absoluta.
    ruta: string;
}

type Fila =
    | { tipo: "vacia" }
    // El título de un worktree.
    | { tipo: "grupo"; arbol: Arbol }
    // `indice` es la posición en la lista.
    | { tipo: "elemento"; elegible: Elegible; indice: number };

// Los archivos cambiados de cada worktree, con búsqueda: la columna izquierda.
export class Lista {
    readonly busqueda: Input;
    private readonly theme: Theme;
    private arboles: readonly Arbol[] = [];
    private elementos: Elegible[] = [];
    private filas: Fila[] = [];
    private indice = 0;
    private inicio = 0;

    constructor(arboles: readonly Arbol[], theme: Theme) {
        this.theme = theme;
        this.busqueda = new Input({
            prompt: "",
            placeholder: textos().buscar,
            placeholderStyle: (texto) => theme.fg("muted", texto),
        });
        this.reemplazar(arboles);
    }

    get elegido(): Elegible | undefined {
        return this.elementos[this.indice];
    }

    // «2/5», o nada si ninguno coincide.
    get posicion() {
        return this.elegido ? `${this.indice + 1}/${this.elementos.length}` : "";
    }

    /** Lo que se volvió a leer, sin perder la búsqueda ni el elegido. */
    reemplazar(arboles: readonly Arbol[]) {
        const antes = this.elegido?.ruta;
        const { indice } = this;
        this.arboles = arboles;
        this.filtrar();
        if (antes === undefined || !this.elegir(antes)) {
            // Ya no tiene cambios: el que queda en su sitio.
            this.indice = Math.max(0, Math.min(indice, this.elementos.length - 1));
        }
    }

    /** Elige ese archivo; false si no está. */
    elegir(ruta: string) {
        const indice = this.elementos.findIndex((elegible) => elegible.ruta === ruta);
        this.indice = Math.max(0, indice);
        return indice >= 0;
    }

    // Sin salirse por los extremos.
    mover(pasos: number) {
        this.indice = Math.max(0, Math.min(this.indice + pasos, this.elementos.length - 1));
    }

    // Una tecla para la búsqueda.
    escribir(datos: string) {
        const antes = this.busqueda.getValue();
        this.busqueda.handleInput(datos);
        if (this.busqueda.getValue() !== antes) {
            this.indice = 0;
            this.inicio = 0;
            this.filtrar();
        }
    }

    private filtrar() {
        const texto = this.busqueda.getValue();
        const buscando = texto.trim() !== "";
        this.elementos = [];
        this.filas = [];
        for (const arbol of this.arboles) {
            const { cambios } = arbol;
            const archivos = buscando ? fuzzyFilter(cambios.archivos, texto, ({ ruta }) => ruta) : cambios.archivos;
            // Sin buscar se ven todos, también los que no tienen cambios.
            if (buscando && archivos.length === 0) {
                continue;
            }
            if (this.filas.length > 0) {
                this.filas.push({ tipo: "vacia" });
            }
            this.filas.push({ tipo: "grupo", arbol });
            for (const archivo of archivos) {
                const elegible = { archivo, cambios, ruta: join(cambios.raiz, archivo.ruta) };
                this.filas.push({ tipo: "elemento", elegible, indice: this.elementos.length });
                this.elementos.push(elegible);
            }
        }
    }

    // En esa fila del último dibujo.
    private elementoEn(y: number) {
        const fila = y < FILAS_ARRIBA ? undefined : this.filas[this.inicio + y - FILAS_ARRIBA];
        return fila?.tipo === "elemento" ? fila : undefined;
    }

    hayArchivoEn(y: number) {
        return this.elementoEn(y) !== undefined;
    }

    /** Elige el archivo de esa fila; false si no hay ninguno. */
    pulsar(y: number) {
        const fila = this.elementoEn(y);
        this.indice = fila?.indice ?? this.indice;
        return fila !== undefined;
    }

    /** `alto` filas de `ancho` columnas. `activa` si tiene el teclado. */
    dibujar(ancho: number, alto: number, activa: boolean): string[] {
        const sitio = Math.max(1, alto - FILAS_ARRIBA);
        this.inicio = desplazar(this.filas, this.indice, this.inicio, sitio);
        const visibles = this.filas.slice(this.inicio, this.inicio + sitio);
        const lineas = [
            this.busqueda.render(ancho)[0] ?? "",
            "",
            ...(visibles.length > 0
                ? visibles.map((fila) => this.dibujarFila(fila, ancho, activa))
                : [this.theme.fg("muted", recortar(textos().sinResultados, ancho, "final"))]),
        ];
        return Array.from({ length: alto }, (_, i) => ajustar(lineas[i] ?? "", ancho));
    }

    private dibujarFila(fila: Fila, ancho: number, activa: boolean) {
        const { theme } = this;
        if (fila.tipo === "vacia") {
            return "";
        }
        if (fila.tipo === "grupo") {
            return this.dibujarArbol(fila.arbol, ancho);
        }
        const { archivo } = fila.elegible;
        const elegida = fila.indice === this.indice;
        const cuenta = pintarCuenta(theme, archivo);
        // Con poco sitio importa más el nombre.
        const libre = ancho - SANGRIA - visibleWidth(cuenta) - 1;
        const nombre = recortar(escaparLinea(archivo.ruta), libre > 4 ? libre : ancho - SANGRIA, "inicio");
        const izquierda =
            `${elegida ? theme.fg("accent", "▌") : " "} ${pintarTipo(theme, archivo)} ` +
            theme.fg("text", elegida ? theme.bold(nombre) : nombre);
        const linea = ajustar(aLosLados(izquierda, cuenta, ancho), ancho);
        return elegida && activa ? theme.bg("selectedBg", linea) : linea;
    }

    // «master · recetas»: la rama y la carpeta.
    private dibujarArbol({ rama, nombre, cambios }: Arbol, ancho: number) {
        const { theme } = this;
        const limpio = cambios.archivos.length === 0 ? theme.fg("dim", textos().limpio) : "";
        const carpeta = escaparLinea(nombre);
        // Si no caben los dos, se recorta la rama.
        const libre = ancho - (limpio === "" ? 0 : visibleWidth(limpio) + 1);
        const corta = rama && recortar(escaparLinea(rama), Math.max(libre - visibleWidth(carpeta) - 3, 0), "final");
        const resto = recortar(corta ? ` · ${carpeta}` : carpeta, libre - visibleWidth(corta ?? ""), "final");
        return aLosLados(theme.fg("accent", theme.bold(corta ?? "")) + theme.fg("muted", resto), limpio, ancho);
    }
}
