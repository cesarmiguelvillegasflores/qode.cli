import type { Theme } from "@earendil-works/pi-coding-agent";
import { Key, isKeyRelease, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { TUI } from "@earendil-works/pi-tui";
import { currentMode } from "../../shared/mode.ts";
import { Scene } from "../../shared/null/scene.ts";
import type { Stage } from "../../shared/null/scene.ts";
import { GAP } from "../../shared/null/balloon.ts";
import { findContainer, focusedComponent, isEditor } from "../../shared/tui.ts";
import type { Pose } from "../../shared/null/motion.ts";
import type { NullPlace, Zone } from "../../shared/zones.ts";
import { History } from "./state.ts";
import type { State, Done, Screen } from "./state.ts";
import { Script } from "./script.ts";
import type { Info, Lesson } from "./lessons.ts";
import { screenOf, commandScreen } from "./screen.ts";
import { reaction } from "./reactions.ts";
import { lessonTexts } from "./lesson-texts.ts";

export interface ClassroomOptions {
    tui: TUI;
    topic: () => Theme;
    lesson: Lesson;
    // Se puede cambiar mientras dura: el modelo, la última herramienta…
    info: Info;
    // Una zona de la pantalla por su id (o prefijo terminado en «:»).
    zone: (id: string) => Zone | undefined;
    // De dónde sale null y adonde vuelve.
    home: () => Zone | undefined;
    // Desde dónde habla sin moverse, junto al chat, si cabe ahí: él con el chat
    // que tiene al lado (Escenario.enCasa).
    besideChat: () => Zone | undefined;
    // Si null ya está fuera (por la lección anterior), desde dónde empieza.
    from?: Pose;
    announce: (place: NullPlace) => void;
    // Si el agente no está trabajando: entonces Esc es de la lección.
    agentStopped: () => boolean;
    onFinish: () => void;
}

type Consumption = { consume: true } | undefined;

// Lo que hace cada trozo de cada pie al pulsarlo con el puntero, en el orden
// en que aparecen («enter seguir · ← volver · esc salir»).
export type FooterAction = "skip" | "goBack" | "exit" | "keyboard";
type FooterKey =
    | "continueFooter"
    | "finalFooter"
    | "waitFooter"
    | "agentFooter"
    | "typedChatFooter"
    | "menuFooter"
    | "menuMouseFooter"
    | "controlFooter";
export const ACTIONS: Record<FooterKey, readonly (FooterAction | undefined)[]> = {
    continueFooter: ["skip", "goBack", "exit"],
    finalFooter: ["skip", "goBack"],
    waitFooter: [undefined, "skip", "exit"],
    agentFooter: [undefined, "skip"],
    typedChatFooter: [undefined, "skip"],
    menuFooter: ["keyboard"],
    menuMouseFooter: ["skip", "exit", "keyboard"],
    controlFooter: ["skip", "goBack", "exit", "keyboard"],
};

// Lo que puede tardar en abrirse la pantalla de un comando.
const RECENT = 3000;

// Una lección en marcha: null flota sobre la pantalla (Escena) mientras el
// usuario usa qode.cli de verdad. En cada fotograma mira qué pantalla está
// abierta y qué hay en el chat, lo apunta en el historial y el guion salta lo
// que ya está hecho. No toma las teclas: solo usa Enter, →, ← y Esc con el chat
// vacío.
export class Classroom {
    private readonly o: ClassroomOptions;
    private readonly script: Script;
    private readonly scene: Scene;
    private readonly history = new History();
    private screen: Screen = "chat";
    private chat = "";
    // Lo que había en el chat al pulsar Enter: si se vacía o se abre una
    // pantalla (como con /login), se envió.
    private pending: string | undefined;
    // Pi está preguntando algo abajo (un permiso).
    private asking = false;
    // null tiene el teclado.
    private control = false;
    // null calla donde está mientras el usuario elige en la charla, que sale
    // de él: la lección no mira la pantalla ni atiende teclas.
    private silent = false;
    // El último comando ejecutado que abre una pantalla conocida, y la
    // pantalla que se le atribuye a un selector genérico mientras dura.
    private lastCommand: { screen: Screen; when: number } | undefined;
    private context: Screen | undefined;

    constructor(options: ClassroomOptions) {
        this.o = options;
        this.script = new Script(options.lesson.steps);
        this.scene = new Scene({
            tui: options.tui,
            topic: options.topic,
            stage: () => this.stage(),
            home: options.home,
            ...(options.from && { from: options.from }),
            announce: options.announce,
            onClose: options.onFinish,
            onPress: (action) => this.press(action as FooterAction),
        });
        this.scene.update();
    }

    get opened() {
        return this.scene.opened;
    }

    // Si null tiene el teclado (Ctrl+H): las teclas son de la lección aunque
    // haya un menú abierto.
    get controlling() {
        return this.control;
    }

    // En el último paso, que invita a pulsar Ctrl+H para aprender otra cosa.
    get inClosing() {
        return this.script.num >= this.script.steps.length - 1;
    }

    // Dónde flota null, para que la charla salga de él; nada si está en su
    // sitio.
    get pose() {
        return this.scene.pose;
    }

    // La lección terminó y null va hacia su sitio.
    get returning() {
        return this.scene.returning;
    }

    silence() {
        this.control = false;
        this.silent = true;
        this.scene.update();
    }

    // Sigue la lección donde estaba.
    talk() {
        this.silent = false;
        this.scene.update();
    }

    // Ctrl+H: pasa el teclado de qode.cli a null, o se lo devuelve.
    toggleControl() {
        this.control = !this.control;
        this.change(() => {});
    }

    // Un botón del globo, pulsado con el puntero: hace lo mismo que su tecla,
    // sin quitarle el foco al menú abierto.
    press(action: FooterAction) {
        if (this.scene.returning) {
            return;
        }
        if (action === "exit") {
            this.terminate();
        } else if (action === "keyboard") {
            this.toggleControl();
        } else {
            // Saltar un paso de explicar es lo mismo que seguir.
            this.change(() => (action === "goBack" ? this.script.back() : this.script.skip()));
        }
    }

    // Las teclas, antes que Pi. Solo consume las que son de la lección.
    key(data: string): Consumption {
        if (isKeyRelease(data) || this.scene.returning || this.silent) {
            return undefined;
        }
        if (this.control) {
            return this.controlKey(data);
        }
        const editor = focusedComponent(this.o.tui);
        if (!isEditor(editor)) {
            return undefined;
        }
        const empty = editor.getText().trim() === "";
        if (matchesKey(data, Key.enter)) {
            if (!empty) {
                this.pending = editor.getText();
                return undefined;
            }
            if (this.script.isManual) {
                return this.change(() => this.script.follow());
            }
            return undefined;
        }
        if (!empty) {
            return undefined;
        }
        if (matchesKey(data, Key.escape)) {
            // Con el agente trabajando, Esc lo detiene, como siempre.
            if (!this.o.agentStopped()) {
                return undefined;
            }
            this.terminate();
            return { consume: true };
        }
        if (matchesKey(data, Key.right)) {
            return this.change(() => this.script.skip());
        }
        if (matchesKey(data, Key.left) && this.script.isManual) {
            return this.change(() => this.script.back());
        }
        return undefined;
    }

    // Con el teclado, null atiende Enter o → (siguiente), ← (atrás) y Esc
    // (salir), y se queda el resto para que no llegue al menú o al chat sin
    // querer. Ctrl+H, que lo devuelve, lo atiende index.ts.
    private controlKey(data: string): { consume: true } {
        if (matchesKey(data, Key.escape)) {
            this.terminate();
            return { consume: true };
        }
        if (matchesKey(data, Key.enter) || matchesKey(data, Key.right)) {
            return this.change(() => (this.script.isManual ? this.script.follow() : this.script.skip()));
        }
        if (matchesKey(data, Key.left)) {
            return this.change(() => this.script.back());
        }
        return { consume: true };
    }

    // Lo que avisa Pi: cambios de modelo, el fin de una respuesta…
    pointAt(done: Done) {
        this.history.append(done);
        this.change(() => {});
    }

    // El menú de comandos ejecuta un comando (sin la barra).
    command(name: string) {
        this.rememberCommand(name);
    }

    // La extensión de permisos pregunta o recibe la respuesta.
    ask(asking: boolean) {
        this.asking = asking;
        this.change(() => {});
    }

    // Termina: null vuelve a su sitio y devuelve el teclado.
    terminate() {
        this.control = false;
        this.scene.goBack();
    }

    // Quita todo en el acto.
    close() {
        this.scene.close();
    }

    private status(): State {
        return {
            screen: this.screen,
            chat: this.chat,
            working: !this.o.agentStopped(),
            mode: currentMode(),
            history: this.history,
        };
    }

    private change(make: () => unknown): { consume: true } {
        make();
        // Fuera del fotograma en curso: volver() y actualizar() dibujan.
        queueMicrotask(() => {
            if (this.silent) {
                return;
            }
            this.script.advance(this.status());
            if (this.script.ended) {
                this.scene.goBack();
            } else {
                this.scene.update();
            }
        });
        return { consume: true };
    }

    private rememberCommand(text: string) {
        const screen = commandScreen(text);
        this.lastCommand = screen && { screen, when: Date.now() };
    }

    // Una pantalla que no se reconoce por su clase es la del comando que se
    // acaba de ejecutar, si abre una: la primera de /login es un selector
    // genérico. Vale hasta volver al chat.
    private withContext(screen: Screen): Screen {
        if (screen === "chat") {
            this.context = undefined;
            return screen;
        }
        if (screen !== "other") {
            return screen;
        }
        if (this.lastCommand && Date.now() - this.lastCommand.when < RECENT) {
            this.context = this.lastCommand.screen;
            this.lastCommand = undefined;
        }
        return this.context ?? "other";
    }

    // Qué hay delante: el chat, una pantalla de Pi en el sitio del editor, un
    // menú de qode con el foco o la pregunta de un permiso.
    private readScreen(): Screen {
        if (this.asking) {
            return "permission";
        }
        const focusTarget = focusedComponent(this.o.tui);
        if (isEditor(focusTarget)) {
            return "chat";
        }
        const inPlace = findContainer(this.o.tui)?.children[0];
        if (inPlace && !isEditor(inPlace)) {
            return screenOf(inPlace);
        }
        return focusTarget ? screenOf(focusTarget) : "chat";
    }

    // En cada fotograma: apunta lo que cambió.
    private observe() {
        const focusTarget = focusedComponent(this.o.tui);
        if (isEditor(focusTarget)) {
            const text = focusTarget.getText();
            if (this.pending !== undefined && text.trim() === "") {
                this.sent();
            } else if (this.pending !== undefined && text !== this.pending) {
                // Enter solo aceptó una sugerencia.
                this.pending = undefined;
            }
            this.chat = text;
        }
        const current = this.readScreen();
        // Un comando que abre una pantalla, como /login, también se envió.
        if (this.pending !== undefined && current !== "chat") {
            this.sent();
        }
        const screen = this.withContext(current);
        if (screen !== this.screen) {
            if (screen === "chat" || this.screen === "chat") {
                // Un menú se abrió después que null: hay que volver delante.
                queueMicrotask(() => this.scene.inFront());
            }
            this.screen = screen;
            if (screen !== "chat") {
                this.history.append({ kind: "screen", screen });
            }
        }
        this.script.advance(this.status());
        if (this.script.ended) {
            queueMicrotask(() => this.scene.goBack());
        }
    }

    private sent() {
        const text = this.pending!;
        this.history.append({ kind: "sending", text });
        this.pending = undefined;
        this.rememberCommand(text);
    }

    private stage(): Stage {
        if (this.silent) {
            return { text: "", footer: { help: "", counter: "" }, quiet: true };
        }
        this.observe();
        const { steps } = this.script;
        const index = Math.min(this.script.num, steps.length - 1);
        const step = steps[index]!;
        const status = this.status();
        const t = lessonTexts();
        // Solo cuentan los pasos que tienen sentido con lo que ha pasado: de
        // dos alternativas («mira lo que hace» o «cuando escribas…») sale una.
        const valid = steps.filter((other, i) => i === index || other.onlyIf?.(status) !== false);
        const num = valid.indexOf(step) + 1;
        const total = `${valid.length}/${valid.length}`;
        // Con el teclado, el usuario lleva la lección: null dice el paso, no
        // comenta la pantalla (que invita a cerrarla con Esc, que ahora sale).
        const comment = this.control ? undefined : reaction(step, this.o.info, status);
        const withMouse = this.o.tui.mode === "fullscreen";
        const settingKey: FooterKey = this.control
            ? "controlFooter"
            : // En un menú las teclas son suyas: Ctrl+H las pasa a null (o
              // con el puntero, se pulsa en el globo).
              this.screen !== "chat"
              ? withMouse
                  ? "menuMouseFooter"
                  : "menuFooter"
              : comment
                ? "waitFooter"
                : this.script.isManual
                  ? // Con algo escrito, Enter lo envía en vez de seguir.
                    status.chat.trim() !== ""
                      ? "typedChatFooter"
                      : num === valid.length
                        ? "finalFooter"
                        : "continueFooter"
                  : status.working
                    ? "agentFooter"
                    : "waitFooter";
        const help = t[settingKey];
        // Los largos (en un menú, con el teclado) se parten en dos líneas si no
        // caben: no cuentan para el ancho, para no ensanchar todos los globos.
        const footers = [t.continueFooter, t.finalFooter, t.waitFooter, t.agentFooter, t.typedChatFooter];
        const base: Stage = {
            ...(this.control && { highlighted: true }),
            text: comment ?? step.text(this.o.info, status),
            footer: {
                help,
                ...(withMouse && { actions: ACTIONS[settingKey] }),
                counter: `${num}/${valid.length}`,
                // Igual en todos los pasos, para que el globo no cambie.
                width: Math.max(...footers.map(visibleWidth)) + GAP + visibleWidth(total),
            },
        };
        // La pregunta de Pi va abajo: null se aparta.
        if (this.screen === "permission") {
            return { ...base, place: "up" };
        }
        // Lo que señala el paso, salvo si null está comentando otra cosa.
        const zone = !comment && step.zone ? this.o.zone(step.zone) : undefined;
        if (this.screen !== "chat") {
            // Al lado del menú, sin taparlo; los menús se corren a la derecha
            // para dejarle sitio. Si no se sabe dónde está, abajo.
            const menu = this.o.zone("menu");
            if (menu) {
                return { ...base, ...(zone && { zone }), beside: menu };
            }
            const { rows, columns } = this.o.tui.terminal;
            return { ...base, ...(zone && { zone }), next: { id: "abajo", row: rows, col: 0, width: columns, height: 0 } };
        }
        if (zone) {
            return { ...base, zone };
        }
        // Sin nada que señalar, habla desde su sitio; si no cabe, arriba.
        const atHome = this.o.besideChat();
        return atHome ? { ...base, atHome } : { ...base, place: "up" };
    }
}
