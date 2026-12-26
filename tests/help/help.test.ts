import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { setTimeout } from "node:timers/promises";
import {
    ExtensionSelectorComponent,
    OAuthSelectorComponent,
    SettingsSelectorComponent,
} from "@earendil-works/pi-coding-agent";
import { EVENTO_COMANDO } from "../../src/shared/command.ts";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container } from "@earendil-works/pi-tui";
import type { Component } from "@earendil-works/pi-tui";
import { Menu } from "../../src/shared/menu.ts";
import { EVENTO_IDIOMA, ponerIdioma } from "../../src/shared/language.ts";
import { desplazamientoX, reservarIzquierda } from "../../src/shared/side.ts";
import { EVENTO_PERMISO } from "../../src/shared/permission.ts";
import { EVENTO_CHAT, EVENTO_NULL, EVENTO_ZONAS } from "../../src/shared/zones.ts";
import { ayuda } from "../../src/extensions/help/index.ts";
import type { Bocadillo } from "../../src/shared/null/bubble.ts";

const CTRL_H = "\x1b[104;5u";
const CTRL_H_REPETIDA = "\x1b[104;5:2u";
const CTRL_H_ANTIGUA = "\x08";
const ENTER = "\r";
const ESC = "\x1b";
// Un poco más que un fotograma de la escena (50 ms).
const FOTOGRAMA = 70;
// Lo que tarda null en volver a su sitio (450 ms) y un fotograma más.
const VIAJE = 900;
// Lo que tarda el globo en salir de null (180 ms) y algo más.
const BROTE = 230;

// Pantallas de mentira: la ayuda solo mira su clase.
const pantalla = <T extends object>(clase: { prototype: T }, datos: object = {}) =>
    Object.assign(Object.create(clase.prototype) as T, datos) as unknown as Component;
const MENU_COMANDOS = pantalla(Menu, { id: "comandos" });
const LOGIN = pantalla(OAuthSelectorComponent);
const AJUSTES = pantalla(SettingsSelectorComponent);
// Un selector genérico de Pi, como el primero de /login.
const SELECTOR = pantalla(ExtensionSelectorComponent);

afterEach(() => {
    ponerIdioma("en");
    // La reserva es del proceso: una lección que quedó abierta no cuenta.
    reservarIzquierda(0);
});

interface Comando {
    description: string;
    handler: (argumentos: string, ctx: unknown) => Promise<void>;
    getArgumentCompletions: (prefijo: string) => { value: string }[] | null;
}

function preparar({
    modelo = "anthropic" as string | undefined,
    mode = "tui",
    skills = ["skill:pdf"],
    // Pantalla completa: Pi manda el puntero a los componentes.
    pantallaCompleta = false,
    // La sesión ya tiene mensajes.
    mensajes = false,
} = {}) {
    const eventos = new Map<string, Function>();
    const deQode = new Map<string, Function>();
    const comandos = new Map<string, Comando>();
    const enviados: { mensaje: { content: string; details: unknown }; opciones: unknown }[] = [];
    const avisos: string[] = [];
    // Dónde dice la ayuda que está null, en orden.
    const lugares: string[] = [];
    const overlays: { abierto: () => boolean; render: () => string[]; componente: any; opciones: any }[] = [];
    let tecla: Function | undefined;
    let charla: Bocadillo | undefined;
    let texto = "";
    let ocupado = false;
    const editor = { actionHandlers: new Map(), getText: () => texto, onSubmit() {} };
    const estado = { foco: editor as unknown };
    const theme = { fg: (_c: string, t: string) => t, bg: (_c: string, t: string) => t, bold: (t: string) => t };
    // Donde Pi pone el editor y, en su lugar, sus menús.
    const contenedor = new Container();
    contenedor.addChild(editor as unknown as Component);
    const tui = {
        children: [contenedor],
        mode: pantallaCompleta ? "fullscreen" : "regular",
        terminal: { rows: 40, columns: 110 },
        getFocusedComponent: () => estado.foco,
        requestRender() {},
        showOverlay(componente: { render: (ancho: number) => string[] }, opciones: unknown) {
            let quitado = false;
            overlays.push({ abierto: () => !quitado, render: () => componente.render(110), componente, opciones });
            return { hide: () => (quitado = true), setHidden() {} };
        },
    };

    ayuda({
        on: (evento: string, f: Function) => eventos.set(evento, f),
        events: {
            on: (evento: string, f: Function) => deQode.set(evento, f),
            emit: (evento: string, datos: any) => evento === EVENTO_NULL && lugares.push(datos.lugar),
        },
        getCommands: () => skills.map((name) => ({ name, source: "skill" })),
        registerCommand: (nombre: string, opciones: Comando) => comandos.set(nombre, opciones),
        registerMessageRenderer() {},
        sendMessage: (mensaje: never, opciones: unknown) => void enviados.push({ mensaje, opciones }),
    } as unknown as ExtensionAPI);

    const ctx = {
        mode,
        model: modelo === undefined ? undefined : { provider: modelo, id: "sonnet", reasoning: true },
        isIdle: () => !ocupado,
        sessionManager: { getEntries: () => (mensajes ? [{ type: "message" }] : []) },
        ui: {
            theme,
            notify: (mensaje: string) => void avisos.push(mensaje),
            onTerminalInput: (f: Function) => (tecla = f),
            custom: (crear: Function, opciones?: { overlayOptions?: unknown }) =>
                new Promise((resolver) => {
                    let creado: Bocadillo | undefined;
                    const terminar = (valor: unknown) => {
                        // El overlay de obtenerTui() también termina enseguida.
                        if (creado !== undefined && creado === charla) {
                            charla = undefined;
                        }
                        resolver(valor);
                    };
                    creado = crear(tui, theme, undefined, terminar);
                    if (opciones?.overlayOptions) {
                        charla = creado;
                    }
                }),
        },
    };
    eventos.get("session_start")?.({}, ctx);

    const zonas = (origen: string, lista: unknown[]) => deQode.get(EVENTO_ZONAS)?.({ origen, zonas: lista });
    zonas("barra", [
        { id: "qode", fila: 0, col: 1, ancho: 8, alto: 1 },
        { id: "modelo", fila: 0, col: 60, ancho: 20, alto: 1 },
    ]);
    zonas("chat", [{ id: "editor", fila: 35, col: 0, ancho: 110, alto: 3, borde: "dentro" }]);

    const abiertos = () => overlays.filter((o) => o.abierto());
    return {
        ctx,
        estado,
        editor,
        enviados,
        avisos,
        lugares,
        comandos,
        deQode,
        zonas,
        evento: (nombre: string, datos: object = {}) => eventos.get(nombre)?.(datos, ctx),
        escribir: (nuevo: string) => void (texto = nuevo),
        // Un menú de Pi en el sitio del editor, con el foco, y quitarlo.
        abrirPantalla: (componente: Component) => {
            contenedor.children[0] = componente;
            estado.foco = componente;
        },
        cerrarPantalla: () => {
            contenedor.children[0] = editor as unknown as Component;
            estado.foco = editor;
        },
        ocupar: (valor: boolean) => void (ocupado = valor),
        charla: () => charla,
        // Lo que dice null, o "" si no está en pantalla.
        escena: () => abiertos().flatMap((o) => o.render()).join("\n").replace(/[│╭╮╰╯─◀▁▔▕▏]/g, " ").replace(/\s+/g, " "),
        abiertos,
        pulsar: async (datos: string) => {
            const resultado = tecla?.(datos);
            await setTimeout(FOTOGRAMA);
            return resultado;
        },
        enCharla: async (...teclas: string[]) => {
            for (const datos of teclas) {
                charla?.handleInput(datos);
            }
            await setTimeout(FOTOGRAMA);
        },
        esperar: () => setTimeout(FOTOGRAMA),
        // Pulsa con el puntero un texto del globo de null (pulsar y soltar).
        clic: async (texto: string) => {
            const globo = overlays.find((o) => o.abierto() && o.componente.handleMouse && o.render().some((l) => l.includes(texto)));
            assert.ok(globo, `no está «${texto}»`);
            const lineas = globo.render();
            const y = lineas.findIndex((l) => l.includes(texto));
            const x = [...lineas[y]!].slice(0, lineas[y]!.indexOf(texto)).length;
            globo.componente.handleMouse({ type: "press", button: "left", x, y });
            const resultado = globo.componente.handleMouse({ type: "click", button: "left", x, y });
            // null viaja a su nuevo sitio; mientras, el globo no se ve ni se pulsa.
            await setTimeout(VIAJE);
            return resultado;
        },
    };
}

test("la lección de skills sigue lo que hace el usuario: menú, Tab, envío y respuesta", async () => {
    const t = preparar();
    assert.deepEqual(await t.pulsar(CTRL_H), { consume: true });
    // La repetición no abre otra.
    assert.deepEqual(await t.pulsar(CTRL_H_REPETIDA), { consume: true });
    await t.enCharla(..."skill", ENTER);
    assert.equal(t.charla(), undefined);
    // null sale del título de la barra hasta su sitio.
    await setTimeout(VIAJE);
    assert.match(t.escena(), /A skill is a recipe/);
    assert.match(t.escena(), /1\/6/);

    // Enter con el chat vacío sigue.
    assert.deepEqual(await t.pulsar(ENTER), { consume: true });
    assert.match(t.escena(), /Press Ctrl\+P and type «skill»/);
    // En un paso de esperar, Enter no hace nada.
    assert.equal(await t.pulsar(ENTER), undefined);

    // Se abre el menú de comandos, con el foco.
    t.estado.foco = MENU_COMANDOS;
    t.zonas("menu", [
        { id: "menu", fila: 5, col: 20, ancho: 66, alto: 25 },
        { id: "comando:skill:pdf", fila: 9, col: 21, ancho: 64, alto: 1, borde: "flechas" },
    ]);
    await t.esperar();
    assert.match(t.escena(), /These are your skills/);
    assert.match(t.escena(), /▶/);

    // Tab cierra el menú y escribe la skill: cuenta lo escrito, no el cierre.
    t.escribir("/skill:pdf ");
    t.estado.foco = t.editor;
    t.zonas("menu", []);
    await t.esperar();
    assert.match(t.escena(), /That's it! Now write after it/);

    // Enter con texto es del chat; al vaciarse, se envió.
    t.escribir("/skill:pdf extract report.pdf");
    assert.equal(await t.pulsar(ENTER), undefined);
    t.escribir("");
    t.ocupar(true);
    await t.esperar();
    assert.match(t.escena(), /reading the skill's instructions/);
    assert.match(t.escena(), /the agent is working/);

    t.ocupar(false);
    t.evento("agent_end");
    await t.esperar();
    assert.match(t.escena(), /Done! Press Ctrl\+H/);
    assert.match(t.escena(), /enter done/);
    await t.pulsar(ENTER);
    // Vuelve al título de la barra y se va.
    await setTimeout(VIAJE);
    assert.equal(t.abiertos().length, 0);
});

test("si se cierra el menú sin elegir, pide abrirlo otra vez", async () => {
    const t = preparar();
    await t.pulsar(CTRL_H);
    await t.enCharla(..."skill", ENTER);
    await t.pulsar(ENTER);
    t.estado.foco = MENU_COMANDOS;
    await t.esperar();
    assert.match(t.escena(), /These are your skills/);
    t.estado.foco = t.editor;
    await t.esperar();
    assert.match(t.escena(), /Press Ctrl\+P again and type «skill»/);
    assert.match(t.escena(), /Press Ctrl\+P/);
});

test("Esc con el chat vacío termina; con el agente trabajando es del agente", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("modelo", t.ctx);
    await t.esperar();
    assert.match(t.escena(), /The model is the AI brain/);
    t.ocupar(true);
    assert.equal(await t.pulsar(ESC), undefined);
    t.ocupar(false);
    t.escribir("hola");
    assert.equal(await t.pulsar(ESC), undefined);
    t.escribir("");
    assert.deepEqual(await t.pulsar(ESC), { consume: true });
    await setTimeout(VIAJE);
    assert.equal(t.abiertos().length, 0);
    // Sin lección, Esc es de Pi.
    assert.equal(await t.pulsar(ESC), undefined);
});

test("los eventos de Pi cumplen los pasos; ← vuelve a la explicación anterior", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("razonamiento", t.ctx);
    await t.pulsar(ENTER);
    await t.pulsar(ENTER);
    assert.match(t.escena(), /Press Shift\+↑/);
    t.evento("thinking_level_select", { level: "high" });
    await t.esperar();
    assert.match(t.escena(), /The level changes color up here/);
    // ← vuelve a la explicación anterior; el paso de cambiarlo ya está hecho
    // y se salta solo.
    await t.pulsar("\x1b[D");
    assert.match(t.escena(), /Up here, next to the model/);
    await t.pulsar(ENTER);
    assert.match(t.escena(), /The level changes color/);
    // → salta un paso aunque no esté hecho.
    await t.pulsar("\x1b[C");
    assert.match(t.escena(), /Done!/);
});

test("el modelo cambiado aparece en lo que dice null", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("modelo", t.ctx);
    await t.pulsar(ENTER);
    assert.match(t.escena(), /Right now sonnet is answering you/);
    t.evento("model_select", { model: { id: "opus", provider: "anthropic" } });
    await t.esperar();
    assert.match(t.escena(), /Right now opus/);
});

test("sin modelo, las lecciones que usan al agente avisan; las demás empiezan", async () => {
    const t = preparar({ modelo: "unknown" });
    await t.comandos.get("help")!.handler("agente", t.ctx);
    assert.match(t.avisos[0]!, /\/login/);
    assert.equal(t.abiertos().length, 0);
    await t.comandos.get("help")!.handler("proveedor", t.ctx);
    await t.esperar();
    assert.match(t.escena(), /The provider is the company/);
    // Sin skills, la lección no necesita al agente.
    const sinSkills = preparar({ modelo: "unknown", skills: [] });
    await sinSkills.comandos.get("help")!.handler("skills", sinSkills.ctx);
    await sinSkills.esperar();
    assert.match(sinSkills.escena(), /A skill is a recipe/);
});

test("cerrar la sesión quita la lección", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("sesiones", t.ctx);
    await t.esperar();
    assert.ok(t.abiertos().length > 0);
    t.evento("session_shutdown");
    assert.equal(t.abiertos().length, 0);
});

test("preguntar otra cosa envía la pregunta al modelo", async () => {
    const t = preparar();
    t.ocupar(true);
    await t.pulsar(CTRL_H);
    await t.enCharla("\x1b[A", ENTER, ..."qué es git", ENTER);
    assert.deepEqual(t.enviados[0]?.opciones, { triggerTurn: true, deliverAs: "followUp" });
    assert.deepEqual(t.enviados[0]?.mensaje.details, { tipo: "pregunta", texto: "qué es git" });
    assert.match(t.enviados[0]!.mensaje.content, /asks: qué es git/);
});

test("el 0x08 con el editor escrito es retroceso", async () => {
    const t = preparar();
    t.escribir("hola");
    assert.equal(await t.pulsar(CTRL_H_ANTIGUA), undefined);
    assert.equal(t.charla(), undefined);
    t.escribir("");
    assert.deepEqual(await t.pulsar(CTRL_H_ANTIGUA), { consume: true });
    assert.ok(t.charla());
});

test("fuera del editor la tecla sigue su camino", async () => {
    const t = preparar();
    t.estado.foco = {};
    assert.equal(await t.pulsar(CTRL_H), undefined);
    assert.equal(await t.pulsar("\x10"), undefined);
});

test("/help completa los temas y avisa de los desconocidos", async () => {
    const t = preparar();
    const help = t.comandos.get("help")!;
    assert.deepEqual(help.getArgumentCompletions("s")?.map(({ value }) => value), ["sesiones", "skills"]);
    assert.equal(help.getArgumentCompletions("skills"), null);
    await help.handler("nada", t.ctx);
    assert.match(t.avisos[0]!, /Unknown topic "nada"/);
});

test("/help sin interfaz avisa y el comando cambia de idioma", async () => {
    const t = preparar({ mode: "print" });
    await t.comandos.get("help")!.handler("", t.ctx);
    assert.match(t.avisos[0]!, /interactive mode/);
    ponerIdioma("es");
    t.deQode.get(EVENTO_IDIOMA)!("es");
    assert.match(t.comandos.get("help")!.description, /^Pedir/);
});

test("en la lección de herramientas, null explica el permiso y se aparta arriba", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("herramientas", t.ctx);
    await t.pulsar(ENTER);
    await t.pulsar(ENTER);
    // El modo; ya está en manual, así que no pide cambiarlo.
    await t.pulsar(ENTER);
    t.escribir("create prueba.txt");
    await t.pulsar(ENTER);
    t.escribir("");
    await t.esperar();
    assert.match(t.escena(), /it has to write to your disk/);
    // La pregunta de permisos se abre abajo, con el foco.
    t.deQode.get(EVENTO_PERMISO)!({ estado: "pregunta", herramienta: "write" });
    t.estado.foco = {};
    await t.esperar();
    assert.match(t.escena(), /This is a permission request for write/);
    t.deQode.get(EVENTO_PERMISO)!({ estado: "respondida", herramienta: "write" });
    t.estado.foco = t.editor;
    await t.esperar();
    assert.match(t.escena(), /That's how you stay in control/);
});

test("durante la lección los menús se corren para dejar sitio a null", async () => {
    const t = preparar();
    assert.equal(desplazamientoX(66, 110), 0);
    await t.comandos.get("help")!.handler("comandos", t.ctx);
    await t.esperar();
    assert.ok(desplazamientoX(66, 110) > 0);
    await t.pulsar(ESC);
    await setTimeout(VIAJE);
    assert.equal(desplazamientoX(66, 110), 0);
});

test("sin sitio junto al chat, null sale del título de la barra y vuelve a él", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("modelo", t.ctx);
    // Aparece sobre el título, arriba a la izquierda, y de ahí viaja.
    const nullAlEmpezar = t.abiertos().find((o) => o.render().some((l) => l.includes("██▄")));
    assert.ok(nullAlEmpezar);
    await t.esperar();
    await t.pulsar(ESC);
    // Vuelve al título antes de irse.
    assert.ok(t.abiertos().length > 0);
    await setTimeout(VIAJE);
    assert.equal(t.abiertos().length, 0);
});

test("null sale de su sitio junto al chat y vuelve a él, sin verse dos veces", async () => {
    const t = preparar({ mensajes: true });
    t.zonas("chat", [
        { id: "null", fila: 35, col: 1, ancho: 7, alto: 4 },
        { id: "editor", fila: 35, col: 10, ancho: 100, alto: 3, borde: "dentro" },
    ]);
    await t.comandos.get("help")!.handler("modelo", t.ctx);
    // Lo primero lo dice desde su sitio, sin moverse.
    await t.esperar();
    assert.deepEqual(t.lugares, []);
    assert.match(t.escena(), /The model is the AI brain/);
    // Para señalar el modelo en la barra, sale.
    await t.pulsar(ENTER);
    assert.deepEqual(t.lugares, ["saliendo"]);
    await setTimeout(VIAJE);
    await t.pulsar(ESC);
    await setTimeout(VIAJE);
    assert.equal(t.abiertos().length, 0);
    assert.deepEqual(t.lugares, ["saliendo", "fuera", "volviendo", "en-casa"]);
});

const JUNTO_AL_CHAT = { id: "null", fila: 35, col: 1, ancho: 7, alto: 4 };

test("el globo sale de null, que sigue junto al chat, y al elegir habla desde ahí", async () => {
    const t = preparar();
    t.zonas("chat", [JUNTO_AL_CHAT, { id: "editor", fila: 35, col: 10, ancho: 100, alto: 3, borde: "dentro" }]);
    await t.pulsar(CTRL_H);
    await setTimeout(BROTE);
    const globo = t.charla()!;
    const lineas = globo.render(globo.opciones.width as number);
    // Pegado a la fila de null, con la colita sobre él.
    assert.equal((globo.opciones.row as number) + lineas.length, JUNTO_AL_CHAT.fila);
    assert.equal((globo.opciones.col as number) + lineas.at(-1)!.indexOf("▼"), 4);
    // null no se ha movido.
    assert.deepEqual(t.lugares, []);
    await t.enCharla(..."mcp", ENTER);
    assert.match(t.escena(), /MCP/);
    assert.deepEqual(t.lugares, []);
    // Hacia el chat, que es lo que señala el siguiente paso.
    await t.pulsar(ENTER);
    assert.equal(t.lugares[0], "saliendo");
});

test("cerrar el globo deja a null en su sitio", async () => {
    const t = preparar();
    await t.pulsar(CTRL_H);
    await t.enCharla(ESC);
    assert.equal(t.charla(), undefined);
    assert.deepEqual(t.lugares, []);
    assert.equal(t.abiertos().length, 0);
});

test("en una lección, el globo sale de donde flota null y la siguiente empieza ahí", async () => {
    const t = preparar();
    t.zonas("chat", [JUNTO_AL_CHAT]);
    await t.comandos.get("help")!.handler("modelo", t.ctx);
    await t.pulsar(ENTER);
    await setTimeout(VIAJE);
    const antes = t.lugares.length;
    void t.comandos.get("help")!.handler("", t.ctx);
    await setTimeout(BROTE);
    // null señala el modelo, en la barra: el globo le cuelga, con la colita hacia él.
    const globo = t.charla()!;
    assert.match(globo.render(globo.opciones.width as number)[0]!, /▲/);
    assert.ok((globo.opciones.row as number) < 20);
    // Calla: su otro globo ya no dice nada de la lección.
    assert.doesNotMatch(t.escena(), /Right now sonnet/);
    // El primer paso no señala nada: null vuelve a su sitio y habla desde ahí.
    await t.enCharla(..."mcp", ENTER);
    assert.deepEqual(t.lugares.slice(antes), ["en-casa", "volviendo"]);
    await setTimeout(VIAJE);
    assert.equal(t.lugares.at(-1), "en-casa");
    assert.match(t.escena(), /MCP/);
});

test("en el sitio de null, el globo no tapa un chat de varias líneas ni un permiso", async () => {
    const t = preparar();
    t.zonas("chat", [JUNTO_AL_CHAT, { id: "editor", fila: 30, col: 10, ancho: 100, alto: 8, borde: "dentro" }]);
    await t.comandos.get("help")!.handler("modelo", t.ctx);
    await t.esperar();
    const globo = t.abiertos().find((o) => o.render().some((l) => l.includes("AI brain")))!;
    assert.equal(globo.opciones.row + globo.render().length, 30);
    // La pregunta de permisos sale abajo: null se aparta arriba.
    t.deQode.get(EVENTO_PERMISO)!({ estado: "pregunta", herramienta: "write" });
    await setTimeout(VIAJE);
    assert.equal(t.lugares.at(-1), "fuera");
    t.deQode.get(EVENTO_PERMISO)!({ estado: "respondida", herramienta: "write" });
    await setTimeout(VIAJE);
    assert.equal(t.lugares.at(-1), "en-casa");
});

test("cerrar el globo a mitad de una lección la continúa", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("modelo", t.ctx);
    await setTimeout(VIAJE);
    void t.comandos.get("help")!.handler("", t.ctx);
    await setTimeout(BROTE);
    await t.enCharla(ESC);
    await t.esperar();
    assert.match(t.escena(), /The model is the AI brain/);
});

test("en el último paso, cerrar el globo o preguntar manda a null a su sitio", async () => {
    for (const teclas of [[ESC], ["\x1b[A", ENTER, "x", ENTER]]) {
        const t = preparar();
        await t.comandos.get("help")!.handler("compactar", t.ctx);
        await setTimeout(VIAJE);
        for (let i = 0; i < 3; i++) {
            await t.pulsar(ENTER);
        }
        await t.pulsar(CTRL_H);
        await t.enCharla(...teclas);
        assert.equal(t.lugares.at(-1), "volviendo");
        await setTimeout(VIAJE);
        assert.equal(t.abiertos().length, 0);
        assert.equal(t.enviados.length, teclas.length > 1 ? 1 : 0);
    }
});

test("desde la portada, el globo espera a que null llegue junto al chat", async () => {
    const t = preparar();
    t.deQode.get(EVENTO_CHAT)!({ estado: "abriendo" });
    assert.deepEqual(await t.pulsar(CTRL_H), { consume: true });
    assert.equal(t.charla(), undefined);
    t.deQode.get(EVENTO_CHAT)!({ estado: "abierto" });
    await t.esperar();
    assert.ok(t.charla());
});

test("/login abre la lista de proveedores: null la explica y sigue al cerrarla", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("proveedor", t.ctx);
    await setTimeout(VIAJE);
    await t.pulsar(ENTER);
    await t.pulsar(ENTER);
    assert.match(t.escena(), /Type \/login and press Enter/);
    // Pi abre la lista en el acto: el chat no llega a verse vacío.
    t.escribir("/login");
    assert.equal(await t.pulsar(ENTER), undefined);
    // Primero pregunta cómo iniciar sesión, con un selector genérico.
    t.abrirPantalla(SELECTOR);
    await t.esperar();
    assert.match(t.escena(), /This is where you connect a provider/);
    assert.match(t.escena(), /press Esc when you're done looking/);
    // Luego, la lista de proveedores: sigue siendo /login.
    t.abrirPantalla(LOGIN);
    await t.esperar();
    assert.match(t.escena(), /This is where you connect a provider/);
    t.escribir("");
    t.cerrarPantalla();
    await t.esperar();
    assert.match(t.escena(), /Your keys are saved/);
});

test("si se adelanta, null lo alcanza: la lista vista antes ya cuenta", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("proveedor", t.ctx);
    await setTimeout(VIAJE);
    // Mientras null aún explica, abre y cierra /login por su cuenta.
    t.abrirPantalla(LOGIN);
    await t.esperar();
    t.cerrarPantalla();
    await t.esperar();
    await t.pulsar(ENTER);
    await t.pulsar(ENTER);
    assert.match(t.escena(), /Your keys are saved/);
});

test("si abre algo que la lección no esperaba, null lo comenta y luego sigue", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("modelo", t.ctx);
    await setTimeout(VIAJE);
    assert.match(t.escena(), /The model is the AI brain/);
    t.abrirPantalla(AJUSTES);
    await t.esperar();
    assert.match(t.escena(), /These are qode\.cli's settings/);
    t.cerrarPantalla();
    await t.esperar();
    assert.match(t.escena(), /The model is the AI brain/);
});

test("cambiar de modelo antes de que lo pida null también cuenta", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("modelo", t.ctx);
    t.evento("model_select", { model: { id: "opus", provider: "anthropic" } });
    await t.pulsar(ENTER);
    await t.pulsar(ENTER);
    assert.match(t.escena(), /opus answers you now/);
});

test("un comando ejecutado desde el menú de comandos también dice qué pantalla abre", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("proveedor", t.ctx);
    await setTimeout(VIAJE);
    await t.pulsar(ENTER);
    await t.pulsar(ENTER);
    t.estado.foco = MENU_COMANDOS;
    await t.esperar();
    t.deQode.get(EVENTO_COMANDO)!({ nombre: "login" });
    t.abrirPantalla(SELECTOR);
    await t.esperar();
    assert.match(t.escena(), /This is where you connect a provider/);
});

test("un selector genérico sin comando reciente es otra pantalla", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("modelo", t.ctx);
    await setTimeout(VIAJE);
    t.abrirPantalla(SELECTOR);
    await t.esperar();
    assert.match(t.escena(), /I'll wait here until you close this/);
});

test("con un menú abierto, Ctrl+H pasa el teclado a null para saltar o salir, y lo devuelve", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("proveedor", t.ctx);
    await setTimeout(VIAJE);
    await t.pulsar(ENTER);
    await t.pulsar(ENTER);
    t.abrirPantalla(LOGIN);
    await t.esperar();
    assert.match(t.escena(), /This is where you connect a provider/);
    assert.match(t.escena(), /ctrl\+h to skip or exit the lesson/);
    // Sin el teclado, las flechas y Esc son del menú.
    assert.equal(await t.pulsar("\x1b[C"), undefined);
    assert.equal(await t.pulsar(ESC), undefined);
    // Ctrl+H se lo da a null: el globo lo dice.
    assert.deepEqual(await t.pulsar(CTRL_H), { consume: true });
    assert.match(t.escena(), /esc exit · ctrl\+h back to qode\.cli/);
    // Lo demás no llega al menú.
    assert.deepEqual(await t.pulsar("x"), { consume: true });
    // → salta el paso, aunque la lista siga abierta.
    assert.deepEqual(await t.pulsar("\x1b[C"), { consume: true });
    assert.match(t.escena(), /Your keys are saved/);
    // Ctrl+H lo devuelve.
    await t.pulsar(CTRL_H);
    assert.match(t.escena(), /ctrl\+h to skip or exit the lesson/);
    assert.equal(await t.pulsar("x"), undefined);
    // Y otra vez, para salir con Esc.
    await t.pulsar(CTRL_H);
    assert.deepEqual(await t.pulsar(ESC), { consume: true });
    await setTimeout(VIAJE);
    assert.equal(t.abiertos().length, 0);
    // Sin lección, Esc vuelve a ser del menú.
    assert.equal(await t.pulsar(ESC), undefined);
});

test("en el último paso, Ctrl+H abre los temas para aprender otra cosa", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("compactar", t.ctx);
    await setTimeout(VIAJE);
    await t.pulsar(ENTER);
    await t.pulsar(ENTER);
    await t.pulsar(ENTER);
    assert.match(t.escena(), /Done!/);
    assert.equal(t.charla(), undefined);
    await t.pulsar(CTRL_H);
    assert.ok(t.charla());
});

test("en pantalla completa, los botones del globo se pulsan aunque un menú tenga el teclado", async () => {
    const t = preparar({ pantallaCompleta: true });
    await t.comandos.get("help")!.handler("proveedor", t.ctx);
    await setTimeout(VIAJE);
    // «enter next» del pie sigue.
    assert.deepEqual(await t.clic("enter next"), { handled: true });
    assert.match(t.escena(), /Up here|You're using/);
    await t.clic("enter next");
    t.escribir("/login");
    await t.pulsar(ENTER);
    t.abrirPantalla(LOGIN);
    await setTimeout(VIAJE);
    // Con la lista abierta, el pie ofrece botones en vez de teclas.
    assert.match(t.escena(), /skip · exit · ctrl\+h use the keys/);
    await t.clic("skip");
    assert.match(t.escena(), /This is the list of providers/);
    // El de las teclas pasa el teclado a null; otra vez, lo devuelve.
    await t.clic("ctrl+h use the keys");
    assert.match(t.escena(), /esc exit · ctrl\+h back to qode\.cli/);
    await t.clic("ctrl+h back to qode.cli");
    // Salir deja la lista abierta.
    await t.clic("exit");
    await setTimeout(VIAJE);
    assert.equal(t.abiertos().length, 0);
    assert.equal(t.estado.foco, LOGIN);
});

test("fuera de pantalla completa no hay botones: el pie solo explica las teclas", async () => {
    const t = preparar();
    await t.comandos.get("help")!.handler("proveedor", t.ctx);
    await setTimeout(VIAJE);
    const globo = t.abiertos().find((o) => o.render().some((l) => l.includes("enter next")))!;
    const lineas = globo.render();
    const y = lineas.findIndex((l) => l.includes("enter next"));
    assert.equal(globo.componente.handleMouse({ type: "click", button: "left", x: lineas[y]!.indexOf("enter"), y }), undefined);
});
