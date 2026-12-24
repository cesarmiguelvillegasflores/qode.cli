import type { Theme } from "@earendil-works/pi-coding-agent";
import { Key, isKeyRelease, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { TUI } from "@earendil-works/pi-tui";
import { Escena } from "../../comun/null/escena.ts";
import type { Escenario } from "../../comun/null/escena.ts";
import { HUECO } from "../../comun/null/globo.ts";
import { buscarContenedor, componenteConFoco, esEditor } from "../../comun/tui.ts";
import type { EstadoTarjeta, Zona } from "../../comun/zonas.ts";
import { Historial } from "./estado.ts";
import type { Estado, Hecho, Pantalla } from "./estado.ts";
import { Guion } from "./guion.ts";
import type { Info, Leccion } from "./lecciones.ts";
import { pantallaDe, pantallaDeComando } from "./pantalla.ts";
import { reaccion } from "./reacciones.ts";
import { textosLecciones } from "./textos-lecciones.ts";

export interface OpcionesClase {
    tui: TUI;
    tema: () => Theme;
    leccion: Leccion;
    // Se puede cambiar mientras dura: el modelo, la última herramienta…
    info: Info;
    // Una zona de la pantalla por su id (o prefijo terminado en «:»).
    zona: (id: string) => Zona | undefined;
    // De dónde sale null y adonde vuelve.
    casa: () => Zona | undefined;
    avisarTarjeta: (estado: EstadoTarjeta) => void;
    // Si el agente no está trabajando: entonces Esc es de la lección.
    agenteParado: () => boolean;
    alTerminar: () => void;
}

type Consumo = { consume: true } | undefined;

// Lo que puede tardar en abrirse la pantalla de un comando.
const RECIENTE = 3000;

// Una lección en marcha: null flota sobre la pantalla (Escena) mientras el
// usuario usa qode.cli de verdad. En cada fotograma mira qué pantalla está
// abierta y qué hay en el chat, lo apunta en el historial y el guion salta lo
// que ya está hecho. No toma las teclas: solo usa Enter, →, ← y Esc con el chat
// vacío.
export class Clase {
    private readonly o: OpcionesClase;
    private readonly guion: Guion;
    private readonly escena: Escena;
    private readonly historial = new Historial();
    private pantalla: Pantalla = "chat";
    private chat = "";
    // Lo que había en el chat al pulsar Enter: si se vacía o se abre una
    // pantalla (como con /login), se envió.
    private pendiente: string | undefined;
    // Pi está preguntando algo abajo (un permiso).
    private preguntando = false;
    // El último comando ejecutado que abre una pantalla conocida, y la
    // pantalla que se le atribuye a un selector genérico mientras dura.
    private ultimoComando: { pantalla: Pantalla; cuando: number } | undefined;
    private contexto: Pantalla | undefined;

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
            if (this.guion.esManual) {
                return this.cambiar(() => this.guion.seguir());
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
        if (matchesKey(datos, Key.left) && this.guion.esManual) {
            return this.cambiar(() => this.guion.atras());
        }
        return undefined;
    }

    // Lo que avisa Pi: cambios de modelo, el fin de una respuesta…
    apuntar(hecho: Hecho) {
        this.historial.agregar(hecho);
        this.cambiar(() => {});
    }

    // El menú de comandos ejecuta un comando (sin la barra).
    comando(nombre: string) {
        this.recordarComando(nombre);
    }

    // La extensión de permisos pregunta o recibe la respuesta.
    preguntar(preguntando: boolean) {
        this.preguntando = preguntando;
        this.cambiar(() => {});
    }

    // Termina: null vuelve a su sitio.
    terminar() {
        this.escena.volver();
    }

    // Quita todo en el acto.
    cerrar() {
        this.escena.cerrar();
    }

    private estado(): Estado {
        return {
            pantalla: this.pantalla,
            chat: this.chat,
            trabajando: !this.o.agenteParado(),
            historial: this.historial,
        };
    }

    private cambiar(hacer: () => unknown): { consume: true } {
        hacer();
        // Fuera del fotograma en curso: volver() y actualizar() dibujan.
        queueMicrotask(() => {
            this.guion.avanzar(this.estado());
            if (this.guion.terminado) {
                this.escena.volver();
            } else {
                this.escena.actualizar();
            }
        });
        return { consume: true };
    }

    private recordarComando(texto: string) {
        const pantalla = pantallaDeComando(texto);
        this.ultimoComando = pantalla && { pantalla, cuando: Date.now() };
    }

    // Una pantalla que no se reconoce por su clase es la del comando que se
    // acaba de ejecutar, si abre una: la primera de /login es un selector
    // genérico. Vale hasta volver al chat.
    private conContexto(pantalla: Pantalla): Pantalla {
        if (pantalla === "chat") {
            this.contexto = undefined;
            return pantalla;
        }
        if (pantalla !== "otra") {
            return pantalla;
        }
        if (this.ultimoComando && Date.now() - this.ultimoComando.cuando < RECIENTE) {
            this.contexto = this.ultimoComando.pantalla;
            this.ultimoComando = undefined;
        }
        return this.contexto ?? "otra";
    }

    // Qué hay delante: el chat, una pantalla de Pi en el sitio del editor, un
    // menú de qode con el foco o la pregunta de un permiso.
    private leerPantalla(): Pantalla {
        if (this.preguntando) {
            return "permiso";
        }
        const foco = componenteConFoco(this.o.tui);
        if (esEditor(foco)) {
            return "chat";
        }
        const enSuSitio = buscarContenedor(this.o.tui)?.children[0];
        if (enSuSitio && !esEditor(enSuSitio)) {
            return pantallaDe(enSuSitio);
        }
        return foco ? pantallaDe(foco) : "chat";
    }

    // En cada fotograma: apunta lo que cambió.
    private observar() {
        const foco = componenteConFoco(this.o.tui);
        if (esEditor(foco)) {
            const texto = foco.getText();
            if (this.pendiente !== undefined && texto.trim() === "") {
                this.enviado();
            } else if (this.pendiente !== undefined && texto !== this.pendiente) {
                // Enter solo aceptó una sugerencia.
                this.pendiente = undefined;
            }
            this.chat = texto;
        }
        const leida = this.leerPantalla();
        // Un comando que abre una pantalla, como /login, también se envió.
        if (this.pendiente !== undefined && leida !== "chat") {
            this.enviado();
        }
        const pantalla = this.conContexto(leida);
        if (pantalla !== this.pantalla) {
            if (pantalla === "chat" || this.pantalla === "chat") {
                // Un menú se abrió después que null: hay que volver delante.
                queueMicrotask(() => this.escena.alFrente());
            }
            this.pantalla = pantalla;
            if (pantalla !== "chat") {
                this.historial.agregar({ tipo: "pantalla", pantalla });
            }
        }
        this.guion.avanzar(this.estado());
        if (this.guion.terminado) {
            queueMicrotask(() => this.escena.volver());
        }
    }

    private enviado() {
        const texto = this.pendiente!;
        this.historial.agregar({ tipo: "envio", texto });
        this.pendiente = undefined;
        this.recordarComando(texto);
    }

    private escenario(): Escenario {
        this.observar();
        const { pasos } = this.guion;
        const indice = Math.min(this.guion.numero, pasos.length - 1);
        const paso = pasos[indice]!;
        const estado = this.estado();
        const t = textosLecciones();
        // Solo cuentan los pasos que tienen sentido con lo que ha pasado: de
        // dos alternativas («mira lo que hace» o «cuando escribas…») sale una.
        const validos = pasos.filter((otro, i) => i === indice || otro.si?.(estado) !== false);
        const numero = validos.indexOf(paso) + 1;
        const total = `${validos.length}/${validos.length}`;
        const comentario = reaccion(paso, this.o.info, estado);
        const ayuda = comentario
            ? t.pieEsperar
            : this.guion.esManual
              ? // Con algo escrito, Enter lo envía en vez de seguir.
                estado.chat.trim() !== ""
                  ? t.pieChatEscrito
                  : numero === validos.length
                    ? t.pieFinal
                    : t.pieSeguir
              : estado.trabajando
                ? t.pieAgente
                : t.pieEsperar;
        const pies = [t.pieSeguir, t.pieFinal, t.pieEsperar, t.pieAgente, t.pieChatEscrito];
        const base: Escenario = {
            texto: comentario ?? paso.texto(this.o.info, estado),
            pie: {
                ayuda,
                cuenta: `${numero}/${validos.length}`,
                // Igual en todos los pasos, para que el globo no cambie.
                ancho: Math.max(...pies.map(visibleWidth)) + HUECO + visibleWidth(total),
            },
        };
        // La pregunta de Pi va abajo: null se aparta.
        if (this.pantalla === "permiso") {
            return { ...base, lugar: "arriba" };
        }
        // Lo que señala el paso, salvo si null está comentando otra cosa.
        const zona = !comentario && paso.zona ? this.o.zona(paso.zona) : undefined;
        if (this.pantalla !== "chat") {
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
