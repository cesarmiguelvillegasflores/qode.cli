import type { Theme } from "@earendil-works/pi-coding-agent";
import { Input, fuzzyFilter, visibleWidth } from "@earendil-works/pi-tui";
import type { Archivo, TipoCambio } from "../../comun/cambios.ts";
import { crearFilas, desplazar } from "../../comun/filas.ts";
import type { Elemento, Fila } from "../../comun/filas.ts";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import { ajustar, aLosLados, pintarCuenta } from "./linea.ts";
import { textos } from "./textos.ts";

const ORDEN: readonly TipoCambio[] = ["modificado", "nuevo", "renombrado", "borrado"];
// La búsqueda y una separación.
const FILAS_ARRIBA = 2;
// La marca del elegido y un espacio.
const SANGRIA = 2;

interface Elegible extends Elemento {
    archivo: Archivo;
}

// Los archivos cambiados, por grupos y con búsqueda: la columna izquierda.
export class Lista {
    readonly busqueda: Input;
    private readonly theme: Theme;
    private readonly todos: Elegible[];
    private elementos: Elegible[];
    private filas: Fila<Elegible>[];
    private indice = 0;
    private inicio = 0;

    constructor(archivos: readonly Archivo[], theme: Theme) {
        const t = textos();
        this.theme = theme;
        this.todos = ORDEN.flatMap((tipo) =>
            archivos
                .filter((archivo) => archivo.tipo === tipo)
                .map((archivo) => ({ archivo, grupo: t.grupos[tipo], titulo: escaparLinea(archivo.ruta) })),
        );
        this.elementos = this.todos;
        this.filas = crearFilas(this.elementos, true);
        this.busqueda = new Input({
            prompt: "",
            placeholder: t.buscar,
            placeholderStyle: (texto) => theme.fg("muted", texto),
        });
    }

    get elegido(): Archivo | undefined {
        return this.elementos[this.indice]?.archivo;
    }

    // «2/5», o nada si ninguno coincide.
    get posicion() {
        return this.elegido ? `${this.indice + 1}/${this.elementos.length}` : "";
    }

    elegir({ ruta }: Archivo) {
        this.indice = Math.max(0, this.elementos.findIndex(({ archivo }) => archivo.ruta === ruta));
    }

    // Sin salirse por los extremos.
    mover(pasos: number) {
        this.indice = Math.max(0, Math.min(this.indice + pasos, this.elementos.length - 1));
    }

    // Una tecla para la búsqueda.
    escribir(datos: string) {
        const antes = this.busqueda.getValue();
        this.busqueda.handleInput(datos);
        const texto = this.busqueda.getValue();
        if (texto === antes) {
            return;
        }
        const buscando = texto.trim() !== "";
        this.elementos = buscando ? fuzzyFilter(this.todos, texto, ({ titulo }) => titulo) : this.todos;
        // Al buscar manda el orden de los resultados.
        this.filas = crearFilas(this.elementos, !buscando);
        this.indice = 0;
        this.inicio = 0;
    }

    /** Elige el archivo de esa fila del último dibujo; false si no hay ninguno. */
    pulsar(y: number) {
        const fila = y < FILAS_ARRIBA ? undefined : this.filas[this.inicio + y - FILAS_ARRIBA];
        if (fila?.tipo !== "elemento") {
            return false;
        }
        this.indice = fila.indice;
        return true;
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

    private dibujarFila(fila: Fila<Elegible>, ancho: number, activa: boolean) {
        const { theme } = this;
        if (fila.tipo === "vacia") {
            return "";
        }
        if (fila.tipo === "grupo") {
            return theme.fg("accent", theme.bold(recortar(fila.texto, ancho, "final")));
        }
        const { archivo, titulo } = fila.elemento;
        const elegida = fila.indice === this.indice;
        const cuenta = pintarCuenta(theme, archivo);
        // Con poco sitio importa más el nombre.
        const libre = ancho - SANGRIA - visibleWidth(cuenta) - 1;
        const nombre = recortar(titulo, libre > 4 ? libre : ancho - SANGRIA, "inicio");
        const izquierda =
            (elegida ? theme.fg("accent", "▌ ") : "  ") + theme.fg("text", elegida ? theme.bold(nombre) : nombre);
        const linea = ajustar(aLosLados(izquierda, cuenta, ancho), ancho);
        return elegida && activa ? theme.bg("selectedBg", linea) : linea;
    }
}
