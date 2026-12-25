import type { Theme } from "@earendil-works/pi-coding-agent";
import { Key, isKeyRelease, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { TUI } from "@earendil-works/pi-tui";
import { modoActual } from "../../comun/modo.ts";
import { Escena } from "../../comun/null/escena.ts";
import type { Escenario } from "../../comun/null/escena.ts";
import { HUECO } from "../../comun/null/globo.ts";
import { buscarContenedor, componenteConFoco, esEditor } from "../../comun/tui.ts";
import type { Pose } from "../../comun/null/movimiento.ts";
import type { LugarNull, Zona } from "../../comun/zonas.ts";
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
    // Desde dónde habla sin moverse, junto al chat, si cabe ahí: él con el chat
    // que tiene al lado (Escenario.enCasa).
    alLadoDelChat: () => Zona | undefined;
    // Si null ya está fuera (por la lección anterior), desde dónde empieza.
    desde?: Pose;
    avisar: (lugar: LugarNull) => void;
    // Si el agente no está trabajando: entonces Esc es de la lección.
    agenteParado: () => boolean;
    alTerminar: () => void;
}

type Consumo = { consume: true } | undefined;

// Lo que hace cada trozo de cada pie al pulsarlo con el puntero, en el orden
// en que aparecen («enter seguir · ← volver · esc salir»).
export type AccionPie = "saltar" | "volver" | "salir" | "teclado";
type ClavePie =
    | "pieSeguir"
    | "pieFinal"
    | "pieEsperar"
    | "pieAgente"
    | "pieChatEscrito"
    | "pieEnMenu"
    | "pieEnMenuRaton"
    | "pieControl";
export const ACCIONES: Record<ClavePie, readonly (AccionPie | undefined)[]> = {
    pieSeguir: ["saltar", "volver", "salir"],
    pieFinal: ["saltar", "volver"],
    pieEsperar: [undefined, "saltar", "salir"],
    pieAgente: [undefined, "saltar"],
    pieChatEscrito: [undefined, "saltar"],
    pieEnMenu: ["teclado"],
    pieEnMenuRaton: ["saltar", "salir", "teclado"],
    pieControl: ["saltar", "volver", "salir", "teclado"],
};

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
    // null tiene el teclado.
    private control = false;
    // null calla donde está mientras el usuario elige en la charla, que sale
    // de él: la lección no mira la pantalla ni atiende teclas.
    private callada = false;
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
            ...(opciones.desde && { desde: opciones.desde }),
            avisar: opciones.avisar,
            alCerrar: opciones.alTerminar,
            alPulsar: (accion) => this.pulsar(accion as AccionPie),
        });
        this.escena.actualizar();
    }

    get abierta() {
        return this.escena.abierta;
    }

    // Si null tiene el teclado (Ctrl+H): las teclas son de la lección aunque
    // haya un menú abierto.
    get controlando() {
        return this.control;
    }

    // En el último paso, que invita a pulsar Ctrl+H para aprender otra cosa.
    get enCierre() {
        return this.guion.numero >= this.guion.pasos.length - 1;
    }

    // Dónde flota null, para que la charla salga de él; nada si está en su
    // sitio.
    get pose() {
        return this.escena.pose;
    }

    // La lección terminó y null va hacia su sitio.
    get volviendo() {
        return this.escena.volviendo;
    }

    callar() {
        this.control = false;
        this.callada = true;
        this.escena.actualizar();
    }

    // Sigue la lección donde estaba.
    hablar() {
        this.callada = false;
        this.escena.actualizar();
    }

    // Ctrl+H: pasa el teclado de qode.cli a null, o se lo devuelve.
    alternarControl() {
        this.control = !this.control;
        this.cambiar(() => {});
    }

    // Un botón del globo, pulsado con el puntero: hace lo mismo que su tecla,
    // sin quitarle el foco al menú abierto.
    pulsar(accion: AccionPie) {
        if (this.escena.volviendo) {
            return;
        }
        if (accion === "salir") {
            this.terminar();
        } else if (accion === "teclado") {
            this.alternarControl();
        } else {
            // Saltar un paso de explicar es lo mismo que seguir.
            this.cambiar(() => (accion === "volver" ? this.guion.atras() : this.guion.saltar()));
        }
    }

    // Las teclas, antes que Pi. Solo consume las que son de la lección.
    tecla(datos: string): Consumo {
        if (isKeyRelease(datos) || this.escena.volviendo || this.callada) {
            return undefined;
        }
        if (this.control) {
            return this.teclaConControl(datos);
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

    // Con el teclado, null atiende Enter o → (siguiente), ← (atrás) y Esc
    // (salir), y se queda el resto para que no llegue al menú o al chat sin
    // querer. Ctrl+H, que lo devuelve, lo atiende index.ts.
    private teclaConControl(datos: string): { consume: true } {
        if (matchesKey(datos, Key.escape)) {
            this.terminar();
            return { consume: true };
        }
        if (matchesKey(datos, Key.enter) || matchesKey(datos, Key.right)) {
            return this.cambiar(() => (this.guion.esManual ? this.guion.seguir() : this.guion.saltar()));
        }
        if (matchesKey(datos, Key.left)) {
            return this.cambiar(() => this.guion.atras());
        }
        return { consume: true };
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

    // Termina: null vuelve a su sitio y devuelve el teclado.
    terminar() {
        this.control = false;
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
            modo: modoActual(),
            historial: this.historial,
        };
    }

    private cambiar(hacer: () => unknown): { consume: true } {
        hacer();
        // Fuera del fotograma en curso: volver() y actualizar() dibujan.
        queueMicrotask(() => {
            if (this.callada) {
                return;
            }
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
        if (this.callada) {
            return { texto: "", pie: { ayuda: "", cuenta: "" }, callado: true };
        }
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
        // Con el teclado, el usuario lleva la lección: null dice el paso, no
        // comenta la pantalla (que invita a cerrarla con Esc, que ahora sale).
        const comentario = this.control ? undefined : reaccion(paso, this.o.info, estado);
        const conRaton = this.o.tui.mode === "fullscreen";
        const clave: ClavePie = this.control
            ? "pieControl"
            : // En un menú las teclas son suyas: Ctrl+H las pasa a null (o
              // con el puntero, se pulsa en el globo).
              this.pantalla !== "chat"
              ? conRaton
                  ? "pieEnMenuRaton"
                  : "pieEnMenu"
              : comentario
                ? "pieEsperar"
                : this.guion.esManual
                  ? // Con algo escrito, Enter lo envía en vez de seguir.
                    estado.chat.trim() !== ""
                      ? "pieChatEscrito"
                      : numero === validos.length
                        ? "pieFinal"
                        : "pieSeguir"
                  : estado.trabajando
                    ? "pieAgente"
                    : "pieEsperar";
        const ayuda = t[clave];
        // Los largos (en un menú, con el teclado) se parten en dos líneas si no
        // caben: no cuentan para el ancho, para no ensanchar todos los globos.
        const pies = [t.pieSeguir, t.pieFinal, t.pieEsperar, t.pieAgente, t.pieChatEscrito];
        const base: Escenario = {
            ...(this.control && { destacado: true }),
            texto: comentario ?? paso.texto(this.o.info, estado),
            pie: {
                ayuda,
                ...(conRaton && { acciones: ACCIONES[clave] }),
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
        if (zona) {
            return { ...base, zona };
        }
        // Sin nada que señalar, habla desde su sitio; si no cabe, arriba.
        const enCasa = this.o.alLadoDelChat();
        return enCasa ? { ...base, enCasa } : { ...base, lugar: "arriba" };
    }
}
