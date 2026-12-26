import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { setTimeout } from "node:timers/promises";
import {
    ExtensionSelectorComponent,
    OAuthSelectorComponent,
    SettingsSelectorComponent,
} from "@earendil-works/pi-coding-agent";
import { COMMAND_EVENT } from "../../src/shared/command.ts";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container } from "@earendil-works/pi-tui";
import type { Component } from "@earendil-works/pi-tui";
import { Menu } from "../../src/shared/menu.ts";
import { LANGUAGE_EVENT, setLanguage } from "../../src/shared/language.ts";
import { scrollX, reserveLeft } from "../../src/shared/side.ts";
import { PERMISSION_EVENT } from "../../src/shared/permission.ts";
import { CHAT_EVENT, NULL_EVENT, ZONES_EVENT } from "../../src/shared/zones.ts";
import { help } from "../../src/extensions/help/index.ts";
import type { SpeechBubble } from "../../src/shared/null/bubble.ts";

const CTRL_H = "\x1b[104;5u";
const CTRL_H_REPEATED = "\x1b[104;5:2u";
const LEGACY_CTRL_H = "\x08";
const ENTER = "\r";
const ESC = "\x1b";
// Un poco más que un fotograma de la escena (50 ms).
const FRAME_IMAGE = 70;
// Lo que tarda null en volver a su sitio (450 ms) y un fotograma más.
const TRAVEL = 900;
// Lo que tarda el globo en salir de null (180 ms) y algo más.
const SPROUT = 230;

// Pantallas de mentira: la ayuda solo mira su clase.
const screen = <T extends object>(classroom: { prototype: T }, data: object = {}) =>
    Object.assign(Object.create(classroom.prototype) as T, data) as unknown as Component;
const COMMANDS_MENU = screen(Menu, { id: "commands" });
const LOGIN = screen(OAuthSelectorComponent);
const SETTINGS = screen(SettingsSelectorComponent);
// Un selector genérico de Pi, como el primero de /login.
const SELECTOR_KIND = screen(ExtensionSelectorComponent);

afterEach(() => {
    setLanguage("en");
    // La reserva es del proceso: una lección que quedó abierta no cuenta.
    reserveLeft(0);
});

interface Command {
    description: string;
    handler: (args: string, ctx: unknown) => Promise<void>;
    getArgumentCompletions: (prefix: string) => { value: string }[] | null;
}

function prepare({
    model = "anthropic" as string | undefined,
    mode = "tui",
    skills = ["skill:pdf"],
    // Pantalla completa: Pi manda el puntero a los componentes.
    fullScreen = false,
    // La sesión ya tiene mensajes.
    messages = false,
} = {}) {
    const eventList = new Map<string, Function>();
    const fromQode = new Map<string, Function>();
    const commands = new Map<string, Command>();
    const sentItems: { message: { content: string; details: unknown }; options: unknown }[] = [];
    const notices: string[] = [];
    // Dónde dice la ayuda que está null, en orden.
    const places: string[] = [];
    const overlays: { open: () => boolean; render: () => string[]; component: any; options: any }[] = [];
    let key: Function | undefined;
    let talk: SpeechBubble | undefined;
    let text = "";
    let busy = false;
    const editor = { actionHandlers: new Map(), getText: () => text, onSubmit() {} };
    const status = { focus: editor as unknown };
    const theme = { fg: (_c: string, t: string) => t, bg: (_c: string, t: string) => t, bold: (t: string) => t };
    // Donde Pi pone el editor y, en su lugar, sus menús.
    const container = new Container();
    container.addChild(editor as unknown as Component);
    const tui = {
        children: [container],
        mode: fullScreen ? "fullscreen" : "regular",
        terminal: { rows: 40, columns: 110 },
        getFocusedComponent: () => status.focus,
        requestRender() {},
        showOverlay(component: { render: (width: number) => string[] }, options: unknown) {
            let removed = false;
            overlays.push({ open: () => !removed, render: () => component.render(110), component, options });
            return { hide: () => (removed = true), setHidden() {} };
        },
    };

    help({
        on: (event: string, f: Function) => eventList.set(event, f),
        events: {
            on: (event: string, f: Function) => fromQode.set(event, f),
            emit: (event: string, data: any) => event === NULL_EVENT && places.push(data.place),
        },
        getCommands: () => skills.map((name) => ({ name, source: "skill" })),
        registerCommand: (name: string, options: Command) => commands.set(name, options),
        registerMessageRenderer() {},
        sendMessage: (message: never, options: unknown) => void sentItems.push({ message, options }),
    } as unknown as ExtensionAPI);

    const ctx = {
        mode,
        model: model === undefined ? undefined : { provider: model, id: "sonnet", reasoning: true },
        isIdle: () => !busy,
        sessionManager: { getEntries: () => (messages ? [{ type: "message" }] : []) },
        ui: {
            theme,
            notify: (message: string) => void notices.push(message),
            onTerminalInput: (f: Function) => (key = f),
            custom: (create: Function, options?: { overlayOptions?: unknown }) =>
                new Promise((resolveIt) => {
                    let created: SpeechBubble | undefined;
                    const terminate = (value: unknown) => {
                        // El overlay de obtenerTui() también termina enseguida.
                        if (created !== undefined && created === talk) {
                            talk = undefined;
                        }
                        resolveIt(value);
                    };
                    created = create(tui, theme, undefined, terminate);
                    if (options?.overlayOptions) {
                        talk = created;
                    }
                }),
        },
    };
    eventList.get("session_start")?.({}, ctx);

    const zones = (origin: string, list: unknown[]) => fromQode.get(ZONES_EVENT)?.({ origin, zones: list });
    zones("bar", [
        { id: "qode", row: 0, col: 1, width: 8, height: 1 },
        { id: "model", row: 0, col: 60, width: 20, height: 1 },
    ]);
    zones("chat", [{ id: "editor", row: 35, col: 0, width: 110, height: 3, border: "inside" }]);

    const openOnes = () => overlays.filter((o) => o.open());
    return {
        ctx,
        status,
        editor,
        sentItems,
        notices,
        places,
        commands,
        fromQode,
        zones,
        event: (name: string, data: object = {}) => eventList.get(name)?.(data, ctx),
        write: (added: string) => void (text = added),
        // Un menú de Pi en el sitio del editor, con el foco, y quitarlo.
        openScreen: (component: Component) => {
            container.children[0] = component;
            status.focus = component;
        },
        closeScreen: () => {
            container.children[0] = editor as unknown as Component;
            status.focus = editor;
        },
        occupy: (value: boolean) => void (busy = value),
        talk: () => talk,
        // Lo que dice null, o "" si no está en pantalla.
        scene: () => openOnes().flatMap((o) => o.render()).join("\n").replace(/[│╭╮╰╯─◀▁▔▕▏]/g, " ").replace(/\s+/g, " "),
        openOnes,
        press: async (data: string) => {
            const result = key?.(data);
            await setTimeout(FRAME_IMAGE);
            return result;
        },
        inTalk: async (...keys: string[]) => {
            for (const data of keys) {
                talk?.handleInput(data);
            }
            await setTimeout(FRAME_IMAGE);
        },
        wait: () => setTimeout(FRAME_IMAGE),
        // Pulsa con el puntero un texto del globo de null (pulsar y soltar).
        click: async (text: string) => {
            const balloon = overlays.find((o) => o.open() && o.component.handleMouse && o.render().some((l) => l.includes(text)));
            assert.ok(balloon, `no está «${text}»`);
            const lines = balloon.render();
            const y = lines.findIndex((l) => l.includes(text));
            const x = [...lines[y]!].slice(0, lines[y]!.indexOf(text)).length;
            balloon.component.handleMouse({ type: "press", button: "left", x, y });
            const result = balloon.component.handleMouse({ type: "click", button: "left", x, y });
            // null viaja a su nuevo sitio; mientras, el globo no se ve ni se pulsa.
            await setTimeout(TRAVEL);
            return result;
        },
    };
}

test("la lección de skills sigue lo que hace el usuario: menú, Tab, envío y respuesta", async () => {
    const t = prepare();
    assert.deepEqual(await t.press(CTRL_H), { consume: true });
    // La repetición no abre otra.
    assert.deepEqual(await t.press(CTRL_H_REPEATED), { consume: true });
    await t.inTalk(..."skill", ENTER);
    assert.equal(t.talk(), undefined);
    // null sale del título de la barra hasta su sitio.
    await setTimeout(TRAVEL);
    assert.match(t.scene(), /A skill is a recipe/);
    assert.match(t.scene(), /1\/6/);

    // Enter con el chat vacío sigue.
    assert.deepEqual(await t.press(ENTER), { consume: true });
    assert.match(t.scene(), /Press Ctrl\+P and type «skill»/);
    // En un paso de esperar, Enter no hace nada.
    assert.equal(await t.press(ENTER), undefined);

    // Se abre el menú de comandos, con el foco.
    t.status.focus = COMMANDS_MENU;
    t.zones("menu", [
        { id: "menu", row: 5, col: 20, width: 66, height: 25 },
        { id: "command:skill:pdf", row: 9, col: 21, width: 64, height: 1, border: "arrows" },
    ]);
    await t.wait();
    assert.match(t.scene(), /These are your skills/);
    assert.match(t.scene(), /▶/);

    // Tab cierra el menú y escribe la skill: cuenta lo escrito, no el cierre.
    t.write("/skill:pdf ");
    t.status.focus = t.editor;
    t.zones("menu", []);
    await t.wait();
    assert.match(t.scene(), /That's it! Now write after it/);

    // Enter con texto es del chat; al vaciarse, se envió.
    t.write("/skill:pdf extract report.pdf");
    assert.equal(await t.press(ENTER), undefined);
    t.write("");
    t.occupy(true);
    await t.wait();
    assert.match(t.scene(), /reading the skill's instructions/);
    assert.match(t.scene(), /the agent is working/);

    t.occupy(false);
    t.event("agent_end");
    await t.wait();
    assert.match(t.scene(), /Done! Press Ctrl\+H/);
    assert.match(t.scene(), /enter done/);
    await t.press(ENTER);
    // Vuelve al título de la barra y se va.
    await setTimeout(TRAVEL);
    assert.equal(t.openOnes().length, 0);
});

test("si se cierra el menú sin elegir, pide abrirlo otra vez", async () => {
    const t = prepare();
    await t.press(CTRL_H);
    await t.inTalk(..."skill", ENTER);
    await t.press(ENTER);
    t.status.focus = COMMANDS_MENU;
    await t.wait();
    assert.match(t.scene(), /These are your skills/);
    t.status.focus = t.editor;
    await t.wait();
    assert.match(t.scene(), /Press Ctrl\+P again and type «skill»/);
    assert.match(t.scene(), /Press Ctrl\+P/);
});

test("Esc con el chat vacío termina; con el agente trabajando es del agente", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("model", t.ctx);
    await t.wait();
    assert.match(t.scene(), /The model is the AI brain/);
    t.occupy(true);
    assert.equal(await t.press(ESC), undefined);
    t.occupy(false);
    t.write("hola");
    assert.equal(await t.press(ESC), undefined);
    t.write("");
    assert.deepEqual(await t.press(ESC), { consume: true });
    await setTimeout(TRAVEL);
    assert.equal(t.openOnes().length, 0);
    // Sin lección, Esc es de Pi.
    assert.equal(await t.press(ESC), undefined);
});

test("los eventos de Pi cumplen los pasos; ← vuelve a la explicación anterior", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("reasoning", t.ctx);
    await t.press(ENTER);
    await t.press(ENTER);
    assert.match(t.scene(), /Press Shift\+↑/);
    t.event("thinking_level_select", { level: "high" });
    await t.wait();
    assert.match(t.scene(), /The level changes color up here/);
    // ← vuelve a la explicación anterior; el paso de cambiarlo ya está hecho
    // y se salta solo.
    await t.press("\x1b[D");
    assert.match(t.scene(), /Up here, next to the model/);
    await t.press(ENTER);
    assert.match(t.scene(), /The level changes color/);
    // → salta un paso aunque no esté hecho.
    await t.press("\x1b[C");
    assert.match(t.scene(), /Done!/);
});

test("el modelo cambiado aparece en lo que dice null", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("model", t.ctx);
    await t.press(ENTER);
    assert.match(t.scene(), /Right now sonnet is answering you/);
    t.event("model_select", { model: { id: "opus", provider: "anthropic" } });
    await t.wait();
    assert.match(t.scene(), /Right now opus/);
});

test("sin modelo, las lecciones que usan al agente avisan; las demás empiezan", async () => {
    const t = prepare({ model: "unknown" });
    await t.commands.get("help")!.handler("agent", t.ctx);
    assert.match(t.notices[0]!, /\/login/);
    assert.equal(t.openOnes().length, 0);
    await t.commands.get("help")!.handler("provider", t.ctx);
    await t.wait();
    assert.match(t.scene(), /The provider is the company/);
    // Sin skills, la lección no necesita al agente.
    const noSkills = prepare({ model: "unknown", skills: [] });
    await noSkills.commands.get("help")!.handler("skills", noSkills.ctx);
    await noSkills.wait();
    assert.match(noSkills.scene(), /A skill is a recipe/);
});

test("cerrar la sesión quita la lección", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("sessions", t.ctx);
    await t.wait();
    assert.ok(t.openOnes().length > 0);
    t.event("session_shutdown");
    assert.equal(t.openOnes().length, 0);
});

test("preguntar otra cosa envía la pregunta al modelo", async () => {
    const t = prepare();
    t.occupy(true);
    await t.press(CTRL_H);
    await t.inTalk("\x1b[A", ENTER, ..."qué es git", ENTER);
    assert.deepEqual(t.sentItems[0]?.options, { triggerTurn: true, deliverAs: "followUp" });
    assert.deepEqual(t.sentItems[0]?.message.details, { kind: "question", text: "qué es git" });
    assert.match(t.sentItems[0]!.message.content, /asks: qué es git/);
});

test("el 0x08 con el editor escrito es retroceso", async () => {
    const t = prepare();
    t.write("hola");
    assert.equal(await t.press(LEGACY_CTRL_H), undefined);
    assert.equal(t.talk(), undefined);
    t.write("");
    assert.deepEqual(await t.press(LEGACY_CTRL_H), { consume: true });
    assert.ok(t.talk());
});

test("fuera del editor la tecla sigue su camino", async () => {
    const t = prepare();
    t.status.focus = {};
    assert.equal(await t.press(CTRL_H), undefined);
    assert.equal(await t.press("\x10"), undefined);
});

test("/help completa los temas y avisa de los desconocidos", async () => {
    const t = prepare();
    const help = t.commands.get("help")!;
    assert.deepEqual(help.getArgumentCompletions("s")?.map(({ value }) => value), ["sessions", "skills"]);
    assert.equal(help.getArgumentCompletions("skills"), null);
    // Also a topic on its own, though another starts the same: Enter must not take that one.
    assert.equal(help.getArgumentCompletions("context"), null);
    await help.handler("nada", t.ctx);
    assert.match(t.notices[0]!, /Unknown topic "nada"/);
});

test("/help sin interfaz avisa y el comando cambia de idioma", async () => {
    const t = prepare({ mode: "print" });
    await t.commands.get("help")!.handler("", t.ctx);
    assert.match(t.notices[0]!, /interactive mode/);
    setLanguage("es");
    t.fromQode.get(LANGUAGE_EVENT)!("es");
    assert.match(t.commands.get("help")!.description, /^Pedir/);
});

test("en la lección de herramientas, null explica el permiso y se aparta arriba", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("tools", t.ctx);
    await t.press(ENTER);
    await t.press(ENTER);
    // El modo; ya está en manual, así que no pide cambiarlo.
    await t.press(ENTER);
    t.write("create prueba.txt");
    await t.press(ENTER);
    t.write("");
    await t.wait();
    assert.match(t.scene(), /it has to write to your disk/);
    // La pregunta de permisos se abre abajo, con el foco.
    t.fromQode.get(PERMISSION_EVENT)!({ status: "question", tool: "write" });
    t.status.focus = {};
    await t.wait();
    assert.match(t.scene(), /This is a permission request for write/);
    t.fromQode.get(PERMISSION_EVENT)!({ status: "answered", tool: "write" });
    t.status.focus = t.editor;
    await t.wait();
    assert.match(t.scene(), /That's how you stay in control/);
});

test("durante la lección los menús se corren para dejar sitio a null", async () => {
    const t = prepare();
    assert.equal(scrollX(66, 110), 0);
    await t.commands.get("help")!.handler("commands", t.ctx);
    await t.wait();
    assert.ok(scrollX(66, 110) > 0);
    await t.press(ESC);
    await setTimeout(TRAVEL);
    assert.equal(scrollX(66, 110), 0);
});

test("sin sitio junto al chat, null sale del título de la barra y vuelve a él", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("model", t.ctx);
    // Aparece sobre el título, arriba a la izquierda, y de ahí viaja.
    const nullAtStart = t.openOnes().find((o) => o.render().some((l) => l.includes("██▄")));
    assert.ok(nullAtStart);
    await t.wait();
    await t.press(ESC);
    // Vuelve al título antes de irse.
    assert.ok(t.openOnes().length > 0);
    await setTimeout(TRAVEL);
    assert.equal(t.openOnes().length, 0);
});

test("null sale de su sitio junto al chat y vuelve a él, sin verse dos veces", async () => {
    const t = prepare({ messages: true });
    t.zones("chat", [
        { id: "null", row: 35, col: 1, width: 7, height: 4 },
        { id: "editor", row: 35, col: 10, width: 100, height: 3, border: "inside" },
    ]);
    await t.commands.get("help")!.handler("model", t.ctx);
    // Lo primero lo dice desde su sitio, sin moverse.
    await t.wait();
    assert.deepEqual(t.places, []);
    assert.match(t.scene(), /The model is the AI brain/);
    // Para señalar el modelo en la barra, sale.
    await t.press(ENTER);
    assert.deepEqual(t.places, ["leaving"]);
    await setTimeout(TRAVEL);
    await t.press(ESC);
    await setTimeout(TRAVEL);
    assert.equal(t.openOnes().length, 0);
    assert.deepEqual(t.places, ["leaving", "outside", "returning", "at-home"]);
});

const BESIDE_CHAT = { id: "null", row: 35, col: 1, width: 7, height: 4 };

test("el globo sale de null, que sigue junto al chat, y al elegir habla desde ahí", async () => {
    const t = prepare();
    t.zones("chat", [BESIDE_CHAT, { id: "editor", row: 35, col: 10, width: 100, height: 3, border: "inside" }]);
    await t.press(CTRL_H);
    await setTimeout(SPROUT);
    const balloon = t.talk()!;
    const lines = balloon.render(balloon.options.width as number);
    // Pegado a la fila de null, con la colita sobre él.
    assert.equal((balloon.options.row as number) + lines.length, BESIDE_CHAT.row);
    assert.equal((balloon.options.col as number) + lines.at(-1)!.indexOf("▼"), 4);
    // null no se ha movido.
    assert.deepEqual(t.places, []);
    await t.inTalk(..."mcp", ENTER);
    assert.match(t.scene(), /MCP/);
    assert.deepEqual(t.places, []);
    // Hacia el chat, que es lo que señala el siguiente paso.
    await t.press(ENTER);
    assert.equal(t.places[0], "leaving");
});

test("cerrar el globo deja a null en su sitio", async () => {
    const t = prepare();
    await t.press(CTRL_H);
    await t.inTalk(ESC);
    assert.equal(t.talk(), undefined);
    assert.deepEqual(t.places, []);
    assert.equal(t.openOnes().length, 0);
});

test("en una lección, el globo sale de donde flota null y la siguiente empieza ahí", async () => {
    const t = prepare();
    t.zones("chat", [BESIDE_CHAT]);
    await t.commands.get("help")!.handler("model", t.ctx);
    await t.press(ENTER);
    await setTimeout(TRAVEL);
    const before = t.places.length;
    void t.commands.get("help")!.handler("", t.ctx);
    await setTimeout(SPROUT);
    // null señala el modelo, en la barra: el globo le cuelga, con la colita hacia él.
    const balloon = t.talk()!;
    assert.match(balloon.render(balloon.options.width as number)[0]!, /▲/);
    assert.ok((balloon.options.row as number) < 20);
    // Calla: su otro globo ya no dice nada de la lección.
    assert.doesNotMatch(t.scene(), /Right now sonnet/);
    // El primer paso no señala nada: null vuelve a su sitio y habla desde ahí.
    await t.inTalk(..."mcp", ENTER);
    assert.deepEqual(t.places.slice(before), ["at-home", "returning"]);
    await setTimeout(TRAVEL);
    assert.equal(t.places.at(-1), "at-home");
    assert.match(t.scene(), /MCP/);
});

test("en el sitio de null, el globo no tapa un chat de varias líneas ni un permiso", async () => {
    const t = prepare();
    t.zones("chat", [BESIDE_CHAT, { id: "editor", row: 30, col: 10, width: 100, height: 8, border: "inside" }]);
    await t.commands.get("help")!.handler("model", t.ctx);
    await t.wait();
    const balloon = t.openOnes().find((o) => o.render().some((l) => l.includes("AI brain")))!;
    assert.equal(balloon.options.row + balloon.render().length, 30);
    // La pregunta de permisos sale abajo: null se aparta arriba.
    t.fromQode.get(PERMISSION_EVENT)!({ status: "question", tool: "write" });
    await setTimeout(TRAVEL);
    assert.equal(t.places.at(-1), "outside");
    t.fromQode.get(PERMISSION_EVENT)!({ status: "answered", tool: "write" });
    await setTimeout(TRAVEL);
    assert.equal(t.places.at(-1), "at-home");
});

test("cerrar el globo a mitad de una lección la continúa", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("model", t.ctx);
    await setTimeout(TRAVEL);
    void t.commands.get("help")!.handler("", t.ctx);
    await setTimeout(SPROUT);
    await t.inTalk(ESC);
    await t.wait();
    assert.match(t.scene(), /The model is the AI brain/);
});

test("en el último paso, cerrar el globo o preguntar manda a null a su sitio", async () => {
    for (const keys of [[ESC], ["\x1b[A", ENTER, "x", ENTER]]) {
        const t = prepare();
        await t.commands.get("help")!.handler("compaction", t.ctx);
        await setTimeout(TRAVEL);
        for (let i = 0; i < 3; i++) {
            await t.press(ENTER);
        }
        await t.press(CTRL_H);
        await t.inTalk(...keys);
        assert.equal(t.places.at(-1), "returning");
        await setTimeout(TRAVEL);
        assert.equal(t.openOnes().length, 0);
        assert.equal(t.sentItems.length, keys.length > 1 ? 1 : 0);
    }
});

test("desde la portada, el globo espera a que null llegue junto al chat", async () => {
    const t = prepare();
    t.fromQode.get(CHAT_EVENT)!({ status: "opening" });
    assert.deepEqual(await t.press(CTRL_H), { consume: true });
    assert.equal(t.talk(), undefined);
    t.fromQode.get(CHAT_EVENT)!({ status: "open" });
    await t.wait();
    assert.ok(t.talk());
});

test("/login abre la lista de proveedores: null la explica y sigue al cerrarla", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("provider", t.ctx);
    await setTimeout(TRAVEL);
    await t.press(ENTER);
    await t.press(ENTER);
    assert.match(t.scene(), /Type \/login and press Enter/);
    // Pi abre la lista en el acto: el chat no llega a verse vacío.
    t.write("/login");
    assert.equal(await t.press(ENTER), undefined);
    // Primero pregunta cómo iniciar sesión, con un selector genérico.
    t.openScreen(SELECTOR_KIND);
    await t.wait();
    assert.match(t.scene(), /This is where you connect a provider/);
    assert.match(t.scene(), /press Esc when you're done looking/);
    // Luego, la lista de proveedores: sigue siendo /login.
    t.openScreen(LOGIN);
    await t.wait();
    assert.match(t.scene(), /This is where you connect a provider/);
    t.write("");
    t.closeScreen();
    await t.wait();
    assert.match(t.scene(), /Your keys are saved/);
});

test("si se adelanta, null lo alcanza: la lista vista antes ya cuenta", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("provider", t.ctx);
    await setTimeout(TRAVEL);
    // Mientras null aún explica, abre y cierra /login por su cuenta.
    t.openScreen(LOGIN);
    await t.wait();
    t.closeScreen();
    await t.wait();
    await t.press(ENTER);
    await t.press(ENTER);
    assert.match(t.scene(), /Your keys are saved/);
});

test("si abre algo que la lección no esperaba, null lo comenta y luego sigue", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("model", t.ctx);
    await setTimeout(TRAVEL);
    assert.match(t.scene(), /The model is the AI brain/);
    t.openScreen(SETTINGS);
    await t.wait();
    assert.match(t.scene(), /These are qode\.cli's settings/);
    t.closeScreen();
    await t.wait();
    assert.match(t.scene(), /The model is the AI brain/);
});

test("cambiar de modelo antes de que lo pida null también cuenta", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("model", t.ctx);
    t.event("model_select", { model: { id: "opus", provider: "anthropic" } });
    await t.press(ENTER);
    await t.press(ENTER);
    assert.match(t.scene(), /opus answers you now/);
});

test("un comando ejecutado desde el menú de comandos también dice qué pantalla abre", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("provider", t.ctx);
    await setTimeout(TRAVEL);
    await t.press(ENTER);
    await t.press(ENTER);
    t.status.focus = COMMANDS_MENU;
    await t.wait();
    t.fromQode.get(COMMAND_EVENT)!({ name: "login" });
    t.openScreen(SELECTOR_KIND);
    await t.wait();
    assert.match(t.scene(), /This is where you connect a provider/);
});

test("un selector genérico sin comando reciente es otra pantalla", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("model", t.ctx);
    await setTimeout(TRAVEL);
    t.openScreen(SELECTOR_KIND);
    await t.wait();
    assert.match(t.scene(), /I'll wait here until you close this/);
});

test("con un menú abierto, Ctrl+H pasa el teclado a null para saltar o salir, y lo devuelve", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("provider", t.ctx);
    await setTimeout(TRAVEL);
    await t.press(ENTER);
    await t.press(ENTER);
    t.openScreen(LOGIN);
    await t.wait();
    assert.match(t.scene(), /This is where you connect a provider/);
    assert.match(t.scene(), /ctrl\+h to skip or exit the lesson/);
    // Sin el teclado, las flechas y Esc son del menú.
    assert.equal(await t.press("\x1b[C"), undefined);
    assert.equal(await t.press(ESC), undefined);
    // Ctrl+H se lo da a null: el globo lo dice.
    assert.deepEqual(await t.press(CTRL_H), { consume: true });
    assert.match(t.scene(), /esc exit · ctrl\+h back to qode\.cli/);
    // Lo demás no llega al menú.
    assert.deepEqual(await t.press("x"), { consume: true });
    // → salta el paso, aunque la lista siga abierta.
    assert.deepEqual(await t.press("\x1b[C"), { consume: true });
    assert.match(t.scene(), /Your keys are saved/);
    // Ctrl+H lo devuelve.
    await t.press(CTRL_H);
    assert.match(t.scene(), /ctrl\+h to skip or exit the lesson/);
    assert.equal(await t.press("x"), undefined);
    // Y otra vez, para salir con Esc.
    await t.press(CTRL_H);
    assert.deepEqual(await t.press(ESC), { consume: true });
    await setTimeout(TRAVEL);
    assert.equal(t.openOnes().length, 0);
    // Sin lección, Esc vuelve a ser del menú.
    assert.equal(await t.press(ESC), undefined);
});

test("en el último paso, Ctrl+H abre los temas para aprender otra cosa", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("compaction", t.ctx);
    await setTimeout(TRAVEL);
    await t.press(ENTER);
    await t.press(ENTER);
    await t.press(ENTER);
    assert.match(t.scene(), /Done!/);
    assert.equal(t.talk(), undefined);
    await t.press(CTRL_H);
    assert.ok(t.talk());
});

test("en pantalla completa, los botones del globo se pulsan aunque un menú tenga el teclado", async () => {
    const t = prepare({ fullScreen: true });
    await t.commands.get("help")!.handler("provider", t.ctx);
    await setTimeout(TRAVEL);
    // «enter next» del pie sigue.
    assert.deepEqual(await t.click("enter next"), { handled: true });
    assert.match(t.scene(), /Up here|You're using/);
    await t.click("enter next");
    t.write("/login");
    await t.press(ENTER);
    t.openScreen(LOGIN);
    await setTimeout(TRAVEL);
    // Con la lista abierta, el pie ofrece botones en vez de teclas.
    assert.match(t.scene(), /skip · exit · ctrl\+h use the keys/);
    await t.click("skip");
    assert.match(t.scene(), /This is the list of providers/);
    // El de las teclas pasa el teclado a null; otra vez, lo devuelve.
    await t.click("ctrl+h use the keys");
    assert.match(t.scene(), /esc exit · ctrl\+h back to qode\.cli/);
    await t.click("ctrl+h back to qode.cli");
    // Salir deja la lista abierta.
    await t.click("exit");
    await setTimeout(TRAVEL);
    assert.equal(t.openOnes().length, 0);
    assert.equal(t.status.focus, LOGIN);
});

test("fuera de pantalla completa no hay botones: el pie solo explica las teclas", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("provider", t.ctx);
    await setTimeout(TRAVEL);
    const balloon = t.openOnes().find((o) => o.render().some((l) => l.includes("enter next")))!;
    const lines = balloon.render();
    const y = lines.findIndex((l) => l.includes("enter next"));
    assert.equal(balloon.component.handleMouse({ type: "click", button: "left", x: lines[y]!.indexOf("enter"), y }), undefined);
});
