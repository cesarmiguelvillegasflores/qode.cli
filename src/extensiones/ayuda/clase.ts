import type { Theme } from "@earendil-works/pi-coding-agent";
import { Key, isKeyRelease, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { TUI } from "@earendil-works/pi-tui";
import { Escena } from "../../comun/null/escena.ts";
import type { Escenario } from "../../comun/null/escena.ts";
import { HUECO } from "../../comun/null/globo.ts";
import { componenteConFoco, esEditor } from "../../comun/tui.ts";
import type { EstadoTarjeta, Zona } from "../../comun/zonas.ts";
import { Guion } from "./guion.ts";
import type { Senal } from "./guion.ts";
import type { Info, Leccion } from "./lecciones.ts";
import { textosLecciones } from "./textos-lecciones.ts";

export interface OpcionesClase {
    tui: TUI;
    tema: () => Theme;
    leccion: Leccion;
    // Se puede cambiar mientras dura: el modelo, la última herramienta…
    info: Info;
    // Una zona de la pantalla por su id (o prefijo terminado en «:»).
    zona: (id: string) => Zona | undefined;
    // La mascota de la tarjeta del inicio, si se ve.
    casa: () => Zona | undefined;
    avisarTarjeta: (estado: EstadoTarjeta) => void;
    // Si el agente no está trabajando: entonces Esc es de la lección.
    agenteParado: () => boolean;
    alTerminar: () => void;
}

type Consumo = { consume: true } | undefined;

// Una lección en marcha: null flota sobre la pantalla (Escena) mientras el
// usuario usa qode.cli de verdad, y el guion avanza con lo que hace. No toma
// las teclas: solo usa Enter, →, ← y Esc con el chat vacío.
export class Clase {
    private readonly o: OpcionesClase;
    private readonly guion: Guion;
    private readonly escena: Escena;
    private textoEditor = "";
    private menuAbierto = false;
    // Lo que había en el chat al pulsar Enter: si se vacía, se envió.
    private pendiente: string | undefined;
    // Pi está preguntando algo abajo (un permiso): null se va arriba.
    private preguntando = false;

    constructor(opciones: OpcionesClase) {
        this.o = opciones;
        this.guion = new Guion(opciones.leccion.pasos);
        this.escena = new Escena({
            tui: opciones.tui,
            tema: opciones.tema,
            escenario: () => this.escenario(),
            casa: opciones.casa,
            avisarTarjeta: opciones.avisarTarjeta,
            alCerrar: opciones.alTerminar,
        });
        this.escena.actualizar();
    }

    get abierta() {
        return this.escena.abierta;
    }

    // Las teclas, antes que Pi. Solo consume las que son de la lección.
    tecla(datos: string): Consumo {
        if (isKeyRelease(datos) || this.escena.volviendo) {
            return undefined;
        }
        const editor = componenteConFoco(this.o.tui);
        if (!esEditor(editor)) {
            return undefined;
        }
        const vacio = editor.getText().trim() === "";
        if (matchesKey(datos, Key.enter)) {
            if (!vacio) {
                this.pendiente = editor.getText();
                return undefined;
            }
            if (this.guion.esperaSeguir) {
                return this.cambiar(() => this.guion.senal({ tipo: "seguir" }));
            }
            return undefined;
        }
        if (!vacio) {
            return undefined;
        }
        if (matchesKey(datos, Key.escape)) {
            // Con el agente trabajando, Esc lo detiene, como siempre.
            if (!this.o.agenteParado()) {
                return undefined;
            }
            this.terminar();
            return { consume: true };
        }
        if (matchesKey(datos, Key.right)) {
            return this.cambiar(() => this.guion.saltar());
        }
        if (matchesKey(datos, Key.left) && this.guion.esperaSeguir) {
            return this.cambiar(() => this.guion.atras());
        }
        return undefined;
    }

    // Lo que avisa Pi: cambios de modelo, permisos, el fin de una respuesta.
    senal(senal: Senal) {
        if (senal.tipo === "evento" && senal.nombre === "permiso") {
            this.preguntando = true;
        } else if (senal.tipo === "evento" && senal.nombre === "permiso-resuelto") {
            this.preguntando = false;
        }
        this.cambiar(() => this.guion.senal(senal));
    }

    // Termina: null vuelve a su sitio.
    terminar() {
        this.escena.volver();
    }

    // Quita todo en el acto.
    cerrar() {
        this.escena.cerrar();
    }

    private cambiar(hacer: () => unknown): { consume: true } {
        hacer();
        // Fuera del fotograma en curso: volver() y actualizar() dibujan.
        queueMicrotask(() => {
            if (this.guion.terminado) {
                this.escena.volver();
            } else {
                this.escena.actualizar();
            }
        });
        return { consume: true };
    }

    // En cada fotograma: qué tiene el foco y qué hay escrito en el chat.
    private observar() {
        const foco = componenteConFoco(this.o.tui);
        const enEditor = esEditor(foco);
        // Primero el chat: al cerrar el menú con Tab, el comando ya está
        // escrito, y eso cuenta antes que el cierre.
        if (enEditor) {
            this.observarEditor(foco.getText());
        }
        const abierto = foco !== null && !enEditor;
        if (abierto !== this.menuAbierto) {
            this.menuAbierto = abierto;
            // El menú se abrió después que null: hay que volver delante.
            queueMicrotask(() => this.escena.alFrente());
            this.senal({ tipo: "menu", abierto });
        }
    }

    private observarEditor(texto: string) {
        if (this.pendiente !== undefined) {
            if (texto.trim() === "") {
                const enviado = this.pendiente;
                this.pendiente = undefined;
                this.senal({ tipo: "enviado", texto: enviado });
            } else if (texto !== this.pendiente) {
                // Enter solo aceptó una sugerencia.
                this.pendiente = undefined;
            }
        }
        if (texto !== this.textoEditor) {
            this.textoEditor = texto;
            this.senal({ tipo: "editor", texto });
        }
    }

    private escenario(): Escenario {
        this.observar();
        const { pasos } = this.guion;
        const indice = Math.min(this.guion.numero, pasos.length - 1);
        const paso = pasos[indice]!;
        const t = textosLecciones();
        const total = `${pasos.length}/${pasos.length}`;
        const espera = paso.espera ?? "seguir";
        const ayuda =
            espera === "seguir"
                ? indice === pasos.length - 1
                    ? t.pieFinal
                    : t.pieSeguir
                : espera === "respuesta" || espera === "permiso"
                  ? t.pieAgente
                  : t.pieEsperar;
        const pies = [t.pieSeguir, t.pieFinal, t.pieEsperar, t.pieAgente];
        const base: Escenario = {
            texto: paso.texto(this.o.info),
            pie: {
                ayuda,
                cuenta: `${indice + 1}/${pasos.length}`,
                // Igual en todos los pasos, para que el globo no cambie.
                ancho: Math.max(...pies.map(visibleWidth)) + HUECO + visibleWidth(total),
            },
        };
        // La pregunta de Pi va abajo: null se aparta.
        if (this.preguntando) {
            return { ...base, lugar: "arriba" };
        }
        const zona = paso.zona ? this.o.zona(paso.zona) : undefined;
        if (this.menuAbierto) {
            // Al lado del menú, sin taparlo; los menús se corren a la derecha
            // para dejarle sitio. Si no se sabe dónde está, abajo.
            const menu = this.o.zona("menu");
            if (menu) {
                return { ...base, ...(zona && { zona }), alLado: menu };
            }
            const { rows, columns } = this.o.tui.terminal;
            return { ...base, ...(zona && { zona }), junto: { id: "abajo", fila: rows, col: 0, ancho: columns, alto: 0 } };
        }
        return zona ? { ...base, zona } : { ...base, lugar: "arriba" };
    }
}
