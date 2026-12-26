import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container, Editor } from "@earendil-works/pi-tui";
import { ponerIdioma } from "../../src/comun/idioma.ts";
import { imagenes } from "../../src/extensiones/imagenes/index.ts";
import { esImagenPegada, marcaAlFinal, marcasDe } from "../../src/extensiones/imagenes/marcas.ts";

afterEach(() => ponerIdioma("en"));

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const RETROCESO = "\x7f";

function pegada(t: TestContext) {
    const ruta = join(tmpdir(), `pi-clipboard-${crypto.randomUUID()}.png`);
    writeFileSync(ruta, Buffer.from(PNG, "base64"));
    t.after(() => rmSync(ruta, { force: true }));
    return ruta;
}

function preparar({ ve = true, mensajes = [] as string[] } = {}) {
    const eventos = new Map<string, Function>();
    const avisos: string[] = [];
    const enviados: any[] = [];
    const tui: any = { terminal: { rows: 30, columns: 80 }, requestRender() {}, children: [new Container()] };
    const editor: any = new Editor(tui, { borderColor: (x: string) => x, selectList: {} } as any);
    editor.actionHandlers = new Map();
    editor.onSubmit = () => {};
    const contenedor = new Container();
    contenedor.addChild(editor);
    tui.children.push(contenedor);
    imagenes({
        on: (nombre: string, f: Function) => eventos.set(nombre, f),
        sendMessage: async (...datos: unknown[]) => void enviados.push(datos),
    } as unknown as ExtensionAPI);
    const ctx = {
        mode: "tui",
        model: { name: "Modelo", input: ve ? ["text", "image"] : ["text"] },
        sessionManager: {
            getEntries: () => mensajes.map((content) => ({ type: "message", message: { role: "user", content } })),
        },
        ui: { notify: (a: string) => avisos.push(a), custom: (f: Function) => void f(tui, {}, {}, () => {}) },
    };
    eventos.get("session_start")!({}, ctx);
    return {
        editor, avisos, enviados,
        enviar: (extra = {}) => eventos.get("input")!({ text: editor.getText(), ...extra }, ctx),
        empezar: () => eventos.get("before_agent_start")!({}, ctx),
        cerrar: () => eventos.get("session_shutdown")!({}, ctx),
    };
}

test("una imagen pegada sale como una marca y va con el mensaje", async (t) => {
    const p = preparar();
    const [una, otra] = [pegada(t), pegada(t)];
    p.editor.insertTextAtCursor(una);
    p.editor.insertTextAtCursor(otra);
    p.editor.insertTextAtCursor("¿qué cambia?");
    assert.equal(p.editor.getText(), "[Image 1] [Image 2] ¿qué cambia?");
    const { action, text, images } = await p.enviar();
    assert.deepEqual([action, text], ["transform", "[Image 1] [Image 2] ¿qué cambia?"]);
    assert.deepEqual(images, Array(2).fill({ type: "image", data: PNG, mimeType: "image/png" }));
    // El modelo sabe también dónde están, una sola vez.
    const { message } = p.empezar();
    assert.equal(message.display, false);
    assert.ok([una, otra].every((ruta) => message.content.includes(JSON.stringify(ruta))));
    assert.equal(p.empezar(), undefined);
});

test("retroceso borra la marca entera, y entonces la imagen no se envía", async (t) => {
    const p = preparar();
    p.editor.insertTextAtCursor("mira ");
    p.editor.insertTextAtCursor(pegada(t));
    p.editor.handleInput(RETROCESO);
    assert.equal(p.editor.getText(), "mira [Image 1]");
    p.editor.handleInput(RETROCESO);
    assert.equal(p.editor.getText(), "mira ");
    p.editor.handleInput(RETROCESO);
    assert.equal(p.editor.getText(), "mira");
    assert.equal(await p.enviar(), undefined);
});

test("lo demás se escribe y se envía como siempre", async (t) => {
    const p = preparar();
    p.editor.insertTextAtCursor("/tmp/otra.png [Image 7]");
    assert.equal(p.editor.getText(), "/tmp/otra.png [Image 7]");
    assert.equal(await p.enviar(), undefined);
    // En un comando, la ruta.
    const ruta = pegada(t);
    p.editor.setText("!file ");
    p.editor.insertTextAtCursor(ruta);
    assert.equal(p.editor.getText(), `!file ${ruta}`);
    // Al acabar la sesión deja el editor como estaba.
    p.cerrar();
    p.editor.setText("");
    p.editor.insertTextAtCursor(ruta);
    assert.equal(p.editor.getText(), ruta);
});

test("a un modelo que no ve imágenes le llega la ruta, y se avisa", async (t) => {
    ponerIdioma("es");
    const p = preparar({ ve: false });
    const ruta = pegada(t);
    p.editor.insertTextAtCursor(ruta);
    assert.equal(p.editor.getText(), "[Imagen 1] ");
    assert.deepEqual(await p.enviar(), { action: "transform", text: `${ruta} ` });
    assert.match(p.avisos[0]!, /Modelo no puede ver imágenes/);
});

test("si el archivo ya no está lo dice, y con el agente trabajando avisa de la ruta en la cola", async (t) => {
    const p = preparar();
    const [una, otra] = [pegada(t), pegada(t)];
    p.editor.insertTextAtCursor(una);
    p.editor.insertTextAtCursor(otra);
    rmSync(una);
    const { images } = await p.enviar({ streamingBehavior: "steer" });
    assert.equal(images.length, 1);
    assert.match(p.avisos[0]!, /\[Image 1\] couldn't be read/);
    assert.deepEqual(p.enviados[0][1], { deliverAs: "steer" });
    assert.equal(p.empezar(), undefined);
});

test("al retomar una conversación sigue la cuenta", (t) => {
    const p = preparar({ mensajes: ["[Imagen 3] y [Image 2]", "nada"] });
    p.editor.insertTextAtCursor(pegada(t));
    assert.equal(p.editor.getText(), "[Image 4] ");
});

test("reconoce las marcas y las rutas de pi", () => {
    assert.deepEqual(marcasDe("[Image 2] [Imagen 1] [Image 2] [Image x]"), [2, 1]);
    assert.equal(marcaAlFinal("a [Imagen 12]")?.largo, 11);
    assert.equal(marcaAlFinal("[Image 1] "), undefined);
    assert.equal(esImagenPegada("/tmp/a.png", "/tmp"), false);
    assert.equal(esImagenPegada(`/otra/pi-clipboard-${crypto.randomUUID()}.png`, "/tmp"), false);
});
