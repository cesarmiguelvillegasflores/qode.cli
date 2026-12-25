import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { Archivo } from "../../comun/cambios.ts";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import { COLORES, leerLineas, partir } from "./diff.ts";
import type { LineaDiff } from "./diff.ts";
import { ajustar, aLosLados, pintarCuenta, pintarTipo } from "./linea.ts";
import type { Elegible } from "./lista.ts";
import { textos } from "./textos.ts";

// Las que se preparan de un diff: nadie repasa más aquí, y bloquearían la
// pantalla.
const LINEAS_MAXIMAS = 5000;
// La ruta y una separación.
const FILAS_ARRIBA = 2;

export interface Opciones {
    // undefined si su contenido no se puede mostrar.
    leerDiff: (elegido: Elegible) => Promise<string[] | undefined>;
    theme: Theme;
    redibujar: () => void;
}

interface Leido {
    lineas: LineaDiff[];
    // Por qué no hay ninguna.
    mensaje: string;
}

// El diff de un archivo, que se desplaza: la columna derecha.
export class Lector {
    private readonly opciones: Opciones;
    private elegido: Elegible | undefined;
    // Al volver a leer los cambios, los archivos son otros y su diff también.
    private readonly leidos = new WeakMap<Archivo, Leido>();
    private leyendo = false;
    private desde = 0;
    private alto = 1;
    private total = 0;
    // Partir las líneas de un diff largo en cada fotograma sería lento.
    private preparado: { de: Leido; ancho: number; filas: string[] } | undefined;

    constructor(opciones: Opciones) {
        this.opciones = opciones;
    }

    /** Las filas de una página, con una de la anterior. */
    get pagina() {
        return Math.max(1, this.alto - 1);
    }

    /** La primera línea que cambió, si ya se leyó. */
    get primeraLinea() {
        const leido = this.elegido && this.leidos.get(this.elegido.archivo);
        return leido?.lineas.find(({ tipo }) => tipo === "mas")?.numero;
    }

    mostrar(elegido: Elegible | undefined) {
        if (elegido?.archivo !== this.elegido?.archivo) {
            // El mismo, vuelto a leer: se queda por donde iba.
            if (elegido?.ruta !== this.elegido?.ruta) {
                this.desde = 0;
            }
            this.elegido = elegido;
            this.leer();
        }
    }

    mover(filas: number) {
        this.desde = Math.max(0, Math.min(this.desde + filas, this.total - this.alto));
    }

    olvidarColores() {
        this.preparado = undefined;
    }

    // De uno en uno: al recorrer la lista deprisa se saltan los de en medio, en vez
    // de abrir un git por cada uno.
    private leer() {
        const { elegido } = this;
        if (this.leyendo || !elegido || this.leidos.has(elegido.archivo)) {
            return;
        }
        this.leyendo = true;
        this.opciones
            .leerDiff(elegido)
            .catch(() => undefined)
            .then((diff) => {
                const t = textos();
                this.leidos.set(elegido.archivo, {
                    lineas: diff ? prepararLineas(diff) : [],
                    mensaje: diff ? t.sinLineas : t.opaco,
                });
                this.leyendo = false;
                this.leer();
                this.opciones.redibujar();
            });
    }

    /** `alto` filas de `ancho` columnas. `activo` si tiene el teclado. */
    dibujar(ancho: number, alto: number, activo: boolean): string[] {
        const archivo = this.elegido?.archivo;
        this.alto = Math.max(1, alto - FILAS_ARRIBA);
        const filas = archivo ? this.prepararFilas(archivo, ancho) : [];
        this.total = filas.length;
        // Mientras se lee no se sabe hasta dónde llega.
        if (archivo && this.leidos.has(archivo)) {
            this.mover(0);
        }
        const lineas = [
            archivo ? this.dibujarCabecera(archivo, ancho, activo) : "",
            "",
            ...(archivo && !this.leidos.has(archivo) ? filas : filas.slice(this.desde, this.desde + this.alto)),
        ];
        return Array.from({ length: alto }, (_, i) => ajustar(lineas[i] ?? "", ancho));
    }

    private dibujarCabecera(archivo: Archivo, ancho: number, activo: boolean) {
        const { theme } = this.opciones;
        const cuenta = pintarCuenta(theme, archivo);
        const libre = Math.max(1, ancho - 2 - visibleWidth(cuenta) - 2);
        const ruta = recortar(escaparLinea(archivo.ruta), libre, "inicio");
        const antes =
            archivo.antes === undefined
                ? ""
                : recortar(`  ← ${escaparLinea(archivo.antes)}`, libre - visibleWidth(ruta), "final");
        return aLosLados(
            `${pintarTipo(theme, archivo)} ` +
                theme.fg(activo ? "accent" : "text", theme.bold(ruta)) +
                theme.fg("dim", antes),
            cuenta,
            ancho,
        );
    }

    private prepararFilas(archivo: Archivo, ancho: number): string[] {
        const leido = this.leidos.get(archivo);
        if (!leido) {
            return [this.opciones.theme.fg("muted", recortar(textos().leyendo, ancho, "final"))];
        }
        if (this.preparado?.de !== leido || this.preparado.ancho !== ancho) {
            this.preparado = { de: leido, ancho, filas: this.pintarDiff(leido, ancho) };
        }
        return this.preparado.filas;
    }

    private pintarDiff({ lineas, mensaje }: Leido, ancho: number): string[] {
        const { theme } = this.opciones;
        if (lineas.length === 0) {
            return partir(mensaje, ancho).map((fila) => theme.fg("muted", fila));
        }
        const cifras = String(lineas.reduce((mayor, { numero = 0 }) => Math.max(mayor, numero), 0)).length;
        const libre = Math.max(1, ancho - cifras - 3);
        return lineas.flatMap(({ tipo, numero, texto }, i) => {
            if (tipo === "trozo") {
                // Una línea de puntos entre trozos; el primero no la necesita.
                const titulo = recortar(`⋯ ${texto}`.trimEnd(), ancho, "final");
                return i === 0 && texto === "" ? [] : [theme.fg("dim", titulo)];
            }
            const signo = tipo === "mas" ? "+" : tipo === "menos" ? "-" : " ";
            return partir(texto, libre).map((parte, fila) =>
                theme.fg("dim", (fila === 0 ? String(numero ?? "") : "").padStart(cifras)) +
                theme.fg(COLORES[tipo], ` ${signo} ${parte}`),
            );
        });
    }
}

function prepararLineas(diff: string[]): LineaDiff[] {
    const lineas = leerLineas(diff.slice(0, LINEAS_MAXIMAS));
    const sobran = diff.length - LINEAS_MAXIMAS;
    return sobran > 0 ? [...lineas, { tipo: "aviso", texto: textos().recortado(sobran) }] : lineas;
}
