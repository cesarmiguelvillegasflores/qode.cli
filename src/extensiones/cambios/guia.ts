import type { Theme } from "@earendil-works/pi-coding-agent";
import { getKeybindings, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { OverlayHandle, TUI } from "@earendil-works/pi-tui";
import { TECLA_CAMBIOS, TECLA_NULL } from "../../comun/atajos.ts";
import type { Archivo } from "../../comun/cambios.ts";
import type { Peticion } from "../../comun/ediciones.ts";
import { idiomaActual } from "../../comun/idioma.ts";
import { Bocadillo } from "../../comun/null/bocadillo.ts";
import { Escena } from "../../comun/null/escena.ts";
import type { Escenario } from "../../comun/null/escena.ts";
import { zonaDePose } from "../../comun/null/movimiento.ts";
import { dibujoMini } from "../../comun/null/tamano.ts";
import { pintarCon } from "../../comun/papeles.ts";
import { sinPreguntas } from "../../comun/tui.ts";
import type { Zona } from "../../comun/zonas.ts";
import type { Pedido } from "./consulta.ts";
import type { LineaDiff } from "./diff.ts";
import { LectorDePartes, crearPeticion } from "./explicacion.ts";
import type { Parte } from "./explicacion.ts";
import type { Elegible } from "./lista.ts";
import { Pregunta } from "./pregunta.ts";
import { textos } from "./textos.ts";
import type { Tramo } from "./visor.ts";

// Lo que el saludo se queda como poco: después, cualquier tecla lo quita.
const SALUDO_MINIMO = 1500;

export interface Opciones {
    tui: TUI;
    tema: () => Theme;
    // null saluda al aparecer; `alSaludar` cuando ya se leyó.
    saludar: boolean;
    alSaludar: () => void;
    // La respuesta según llega; undefined si no hay modelo.
    consultar: (pedido: Pedido, signal: AbortSignal) => AsyncIterable<string> | undefined;
    peticionesDe: (ruta: string) => Peticion[];
}

// Lo que null necesita de la vista donde está.
export interface Anfitrion {
    // Su sitio junto a la lista, si cabe.
    casa: () => Zona | undefined;
    // Trae esas filas del archivo a la vista y las resalta.
    resaltar: (tramo: Tramo | undefined) => void;
    // Dónde quedaron.
    zonaDe: (tramo: Tramo) => Zona;
    redibujar: () => void;
}

// De qué se habla.
export interface Asunto {
    elegido: Elegible;
    lineas: readonly LineaDiff[];
    senalado: Tramo | undefined;
    // El primer cambio, junto al que piensa si no hay nada señalado.
    cambio: Tramo | undefined;
}

type Estado =
    | { tipo: "saludo"; desde: number | undefined }
    // Dice algo que no es una explicación: que falta un modelo o que falló.
    | { tipo: "aviso"; texto: string; reintentar: boolean }
    | { tipo: "nubes"; partes: Parte[]; i: number; terminado: boolean }
    | { tipo: "pregunta"; antes: Extract<Estado, { tipo: "nubes" }> };

type Accion = "seguir" | "volver" | "terminar" | "preguntar" | "reintentar";

// null en la vista de cambios: aparece, se ofrece y explica un archivo o lo señalado en
// nubes, junto a las filas de las que habla. Mientras lo hace, las teclas son suyas.
export class Guia {
    private readonly o: Opciones;
    private readonly anfitrion: Anfitrion;
    private escena: Escena | undefined;
    // Sin estado, null está en su sitio, llegando a él o marchándose.
    private estado: Estado | undefined;
    private asunto: Asunto | undefined;
    // Lo último que se le preguntó, para reintentarlo.
    private pregunta: { texto: string; antes: string } | undefined;
    private pedido: AbortController | undefined;
    private globo: OverlayHandle | undefined;
    private cerrada = false;
    // Repetir una explicación no gasta. Al cambiar, el archivo es otro objeto.
    private readonly sabidas = new WeakMap<Archivo, Map<string, Parte[]>>();

    constructor(opciones: Opciones, anfitrion: Anfitrion) {
        this.o = opciones;
        this.anfitrion = anfitrion;
        if (opciones.saludar) {
            this.estado = { tipo: "saludo", desde: undefined };
        }
    }

    /** null se forma en espiral. Hay que llamarla con la vista ya en pantalla. */
    aparecer() {
        this.salir(true);
    }

    /** Explica algo: las teclas son de null. */
    get hablando() {
        return this.estado !== undefined && this.estado.tipo !== "saludo";
    }

    /** null en miniatura en su sitio, con su tecla: `ancho` columnas. */
    dibujarCasa(ancho: number): string[] {
        const { tui } = this.o;
        const tema = this.o.tema();
        const t = textos();
        const alLado = ["", tema.fg("muted", t.consultar), tema.fg("dim", TECLA_NULL), ""];
        return dibujoMini(process.env).map((linea, i) => {
            // Si está fuera, queda su hueco.
            const nulo = this.escena ? " ".repeat(visibleWidth(linea)) : pintarCon(tui, tema, "logo", linea);
            return ancho >= 7 + 2 + t.consultar.length ? `${nulo}  ${alLado[i] ?? ""}` : nulo;
        });
    }

    /** Explica un archivo, o lo señalado en él. */
    explicar(asunto: Asunto) {
        if (this.estado?.tipo === "saludo") {
            this.o.alSaludar();
        }
        this.asunto = asunto;
        this.pregunta = undefined;
        const sabida = this.sabidas.get(asunto.elegido.archivo)?.get(this.clave());
        if (sabida) {
            this.presentar({ tipo: "nubes", partes: sabida, i: 0, terminado: true });
        } else {
            void this.pedir();
        }
    }

    /** Cualquier tecla; false si no es para null. */
    tecla(datos: string): boolean {
        const { estado } = this;
        if (estado?.tipo === "saludo") {
            if (estado.desde !== undefined && Date.now() - estado.desde >= SALUDO_MINIMO) {
                this.terminar();
            }
            return false;
        }
        if (!estado || matchesKey(datos, TECLA_CAMBIOS)) {
            return false;
        }
        const teclas = getKeybindings();
        if (teclas.matches(datos, "tui.select.cancel")) {
            this.hacer("terminar");
        } else if (teclas.matches(datos, "tui.select.confirm") || matchesKey(datos, "right")) {
            this.hacer(estado.tipo === "aviso" && estado.reintentar ? "reintentar" : "seguir");
        } else if (matchesKey(datos, "left")) {
            this.hacer("volver");
        } else if (matchesKey(datos, "p")) {
            this.hacer("preguntar");
        }
        return true;
    }

    /** null deja de explicar y vuelve a su sitio. */
    terminar() {
        if (this.estado?.tipo === "saludo") {
            this.o.alSaludar();
        }
        this.pedido?.abort();
        this.pedido = undefined;
        this.cerrarGlobo();
        this.estado = undefined;
        this.anfitrion.resaltar(undefined);
        this.escena?.volver();
        this.anfitrion.redibujar();
    }

    /** Lo quita todo en el acto. */
    cerrar() {
        this.cerrada = true;
        this.pedido?.abort();
        this.cerrarGlobo();
        this.escena?.cerrar();
    }

    private hacer(accion: Accion) {
        const { estado } = this;
        if (accion === "terminar" || estado?.tipo === "saludo") {
            this.terminar();
        } else if (accion === "reintentar") {
            void this.pedir();
        } else if (estado?.tipo === "aviso") {
            this.terminar();
        } else if (estado?.tipo === "nubes") {
            const { partes, i, terminado } = estado;
            const ultima = i >= partes.length - 1;
            if (accion === "volver") {
                this.presentar({ ...estado, i: Math.max(0, i - 1) });
            } else if (accion === "preguntar") {
                if (terminado && ultima) {
                    this.abrirPregunta(estado);
                }
            } else if (!ultima) {
                this.presentar({ ...estado, i: i + 1 });
            } else if (terminado) {
                this.terminar();
            }
        }
    }

    private presentar(estado: Estado) {
        this.estado = estado;
        if (estado.tipo === "nubes") {
            this.anfitrion.resaltar(this.tramoDe(estado));
        } else {
            this.anfitrion.resaltar(undefined);
        }
        this.salir(false);
        this.anfitrion.redibujar();
    }

    // De lo que habla ahora o, mientras piensa, lo que va a explicar.
    private tramoDe({ partes, i }: Extract<Estado, { tipo: "nubes" }>) {
        return partes.length === 0 ? (this.asunto?.senalado ?? this.asunto?.cambio) : partes[i]?.tramo;
    }

    private async pedir() {
        const { asunto, pregunta } = this;
        if (!asunto) {
            return;
        }
        const { elegido, lineas, senalado } = asunto;
        this.pedido?.abort();
        const pedido = new AbortController();
        this.pedido = pedido;
        const partes: Parte[] = [];
        const poner = (nuevas: readonly Parte[], terminado: boolean) => {
            const { estado } = this;
            if (estado?.tipo !== "nubes" || (nuevas.length === 0 && !terminado)) {
                return;
            }
            const primera = partes.length === 0;
            partes.push(...nuevas);
            const nuevo = { ...estado, partes, terminado };
            // Lo que ya se está leyendo no se mueve.
            if (primera) {
                this.presentar(nuevo);
            } else {
                this.estado = nuevo;
            }
        };
        const t = textos();
        try {
            const respuesta = this.o.consultar(
                crearPeticion({
                    archivo: elegido.archivo,
                    lineas,
                    senalado,
                    peticiones: this.o.peticionesDe(elegido.ruta),
                    pregunta,
                    idioma: idiomaActual(),
                }),
                pedido.signal,
            );
            if (!respuesta) {
                this.presentar({ tipo: "aviso", texto: t.sinModelo, reintentar: false });
                return;
            }
            this.presentar({ tipo: "nubes", partes, i: 0, terminado: false });
            const lector = new LectorDePartes(lineas.length);
            for await (const trozo of respuesta) {
                if (pedido.signal.aborted) {
                    return;
                }
                poner(lector.agregar(trozo), false);
            }
            const ultimas = lector.terminar();
            if (pedido.signal.aborted) {
                return;
            }
            if (partes.length + ultimas.length === 0) {
                throw new Error(t.sinRespuesta);
            }
            poner(ultimas, true);
            if (!pregunta) {
                const suyas = this.sabidas.get(elegido.archivo) ?? new Map<string, Parte[]>();
                this.sabidas.set(elegido.archivo, suyas.set(this.clave(), partes));
            }
        } catch (error) {
            if (!pedido.signal.aborted) {
                const motivo = error instanceof Error ? error.message : String(error);
                this.presentar({ tipo: "aviso", texto: t.fallaNull(motivo.slice(0, 160)), reintentar: true });
            }
        }
    }

    private clave() {
        const senalado = this.asunto?.senalado;
        return `${idiomaActual()} ${senalado ? `${senalado.desde}-${senalado.hasta}` : "entero"}`;
    }

    private abrirPregunta(antes: Extract<Estado, { tipo: "nubes" }>) {
        const { tui } = this.o;
        const theme = this.o.tema();
        this.estado = { tipo: "pregunta", antes };
        const globo = new Bocadillo({
            tui,
            nulo: () => (this.escena?.pose ? zonaDePose(this.escena.pose) : (this.anfitrion.casa() ?? CENTRO)),
            borde: (texto) => theme.fg("borderAccent", texto),
            contenido: new Pregunta({
                theme,
                enviar: (texto) => {
                    this.cerrarGlobo();
                    this.pregunta = { texto, antes: antes.partes.map((parte) => parte.texto).join("\n") };
                    void this.pedir();
                },
                cerrar: () => {
                    this.cerrarGlobo();
                    this.presentar(antes);
                },
            }),
        });
        const handle = tui.showOverlay(globo, globo.opciones);
        this.globo = {
            ...handle,
            hide: () => {
                globo.dispose();
                handle.hide();
            },
        };
    }

    private cerrarGlobo() {
        this.globo?.hide();
        this.globo = undefined;
    }

    // null sale de su sitio, si no está ya fuera.
    private salir(aparicion: boolean) {
        if (this.cerrada || (this.escena && !this.escena.volviendo)) {
            return;
        }
        this.escena?.cerrar();
        const { tui, tema } = this.o;
        const escena = new Escena({
            tui,
            tema,
            escenario: () => this.escenario(),
            casa: this.anfitrion.casa,
            // Sin sitio propio, no hay de dónde salir.
            aparicion: aparicion || this.anfitrion.casa() === undefined,
            visible: sinPreguntas(tui),
            alPulsar: (accion) => this.hacer(accion as Accion),
            alCerrar: () => {
                if (this.escena === escena) {
                    this.escena = undefined;
                    this.anfitrion.redibujar();
                }
            },
        });
        this.escena = escena;
    }

    private escenario(): Escenario {
        const { estado, escena } = this;
        const t = textos();
        const callado = { texto: "", pie: { ayuda: "", cuenta: "" }, callado: true };
        if (!estado) {
            // Aparece sin nada que decir: se va a su sitio.
            if (escena && !escena.apareciendo && !escena.volviendo) {
                queueMicrotask(() => {
                    if (!this.estado) {
                        escena.volver();
                    }
                });
            }
            return callado;
        }
        switch (estado.tipo) {
            case "saludo":
                if (!escena?.apareciendo) {
                    estado.desde ??= Date.now();
                }
                return { texto: t.saludo, pie: { ayuda: t.pieSaludo, cuenta: "", acciones: ["terminar"] } };
            case "aviso":
                return {
                    texto: estado.texto,
                    pie: estado.reintentar
                        ? { ayuda: t.pieReintentar, cuenta: "", acciones: ["reintentar", "terminar"] }
                        : { ayuda: t.pieAviso, cuenta: "", acciones: ["terminar"] },
                };
            case "pregunta":
                return callado;
            case "nubes":
                return this.nube(estado);
        }
    }

    private nube(estado: Extract<Estado, { tipo: "nubes" }>): Escenario {
        const { partes, i, terminado } = estado;
        const t = textos();
        // Si habla del archivo entero, se queda junto a lo que se le pidió explicar.
        const tramo = this.tramoDe(estado) ?? this.asunto?.senalado ?? this.asunto?.cambio;
        const junto = tramo && { zona: this.anfitrion.zonaDe(tramo), sinMarco: true };
        const parte = partes[i];
        if (!parte) {
            return { texto: t.pensando, pie: { ayuda: t.piePensando, cuenta: "", acciones: ["terminar"] }, ...junto };
        }
        const ultima = i === partes.length - 1;
        const trozos: [string, Accion | undefined][] = [
            ultima ? (terminado ? [t.preguntarle, "preguntar"] : [t.esperando, undefined]) : [t.seguir, "seguir"],
            ...(i > 0 ? [[t.atras, "volver"] as [string, Accion]] : []),
            [t.salir, "terminar"],
        ];
        return {
            texto: parte.texto,
            pie: {
                ayuda: trozos.map(([texto]) => texto).join(" · "),
                cuenta: `${i + 1}/${terminado ? partes.length : "…"}`,
                acciones: trozos.map(([, accion]) => accion),
            },
            destacado: true,
            ...junto,
        };
    }
}

const CENTRO: Zona = { id: "null", fila: 1, col: 1, ancho: 1, alto: 1 };
