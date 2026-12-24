import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { IDIOMAS, ponerIdioma } from "../../src/comun/idioma.ts";
import { Historial } from "../../src/extensiones/ayuda/estado.ts";
import type { Estado, Pantalla } from "../../src/extensiones/ayuda/estado.ts";
import { crearLeccion } from "../../src/extensiones/ayuda/lecciones.ts";
import { reaccion } from "../../src/extensiones/ayuda/reacciones.ts";
import type { Info } from "../../src/extensiones/ayuda/lecciones.ts";
import { TEMAS } from "../../src/extensiones/ayuda/temas.ts";
import { textosLecciones } from "../../src/extensiones/ayuda/textos-lecciones.ts";

afterEach(() => ponerIdioma("en"));

const CONOCIDAS = new Set(["qode", "carpeta", "modelo", "editor", "pie", "menu"]);

const conTodo: Info = {
    modelo: "sonnet",
    proveedor: "anthropic",
    skills: ["skill:pdf"],
    plantillas: ["review"],
    herramienta: "read",
    teclas: { modelo: "ctrl+l", razonamiento: "shift+tab" },
};
const enEl = (pantalla: Pantalla): Estado => ({ pantalla, chat: "", trabajando: false, historial: new Historial() });
const chat = enEl("chat");

const sinNada: Info = { skills: [], plantillas: [], teclas: { modelo: "/model", razonamiento: "/thinking" } };

test("cada tema tiene lección, con textos en cada idioma, y termina en el cierre", () => {
    for (const idioma of IDIOMAS) {
        ponerIdioma(idioma);
        for (const info of [conTodo, sinNada]) {
            for (const { id } of TEMAS) {
                const { pasos } = crearLeccion(id, info);
                assert.ok(pasos.length >= 2, id);
                for (const paso of pasos) {
                    const texto = paso.texto(info, chat);
                    assert.ok(texto.length > 10, `${idioma} ${id}`);
                    assert.doesNotMatch(texto, /undefined/, `${idioma} ${id}`);
                    if (paso.zona) {
                        assert.ok(CONOCIDAS.has(paso.zona) || paso.zona.startsWith("comando:"), paso.zona);
                    }
                }
                assert.equal(pasos.at(-1)!.texto(info, chat), textosLecciones().cierre);
            }
        }
    }
});

test("se adaptan a lo que tiene el usuario", () => {
    assert.equal(crearLeccion("skills", conTodo).necesitaModelo, true);
    assert.equal(crearLeccion("skills", sinNada).necesitaModelo, false);
    assert.match(crearLeccion("skills", sinNada).pasos[1]!.texto(sinNada, chat), /don't have skills yet/);
    assert.match(crearLeccion("plantillas", conTodo).pasos[1]!.texto(conTodo, chat), /\/review/);
    assert.match(crearLeccion("modelo", conTodo).pasos[2]!.texto(conTodo, chat), /Press ctrl\+l/);
    assert.match(crearLeccion("agente", conTodo).pasos[2]!.texto(conTodo, chat), /read tool/);
    assert.equal(crearLeccion("agente", sinNada).necesitaModelo, true);
    assert.equal(crearLeccion("modelo", sinNada).necesitaModelo, false);
});

test("los textos cambian con lo que se ve", () => {
    const aqui = crearLeccion("skills", conTodo).pasos[2]!;
    assert.match(aqui.texto(conTodo, enEl("comandos")), /These are your skills/);
    assert.match(aqui.texto(conTodo, chat), /Press Ctrl\+P again/);
    const anadir = crearLeccion("mcp", conTodo).pasos[3]!;
    assert.match(anadir.texto(conTodo, chat), /don't have servers yet/);
    const vio = new Historial();
    vio.agregar({ tipo: "pantalla", pantalla: "mcp" });
    assert.doesNotMatch(anadir.texto(conTodo, { ...chat, historial: vio }), /don't have servers/);
});

test("null comenta las pantallas que el paso no esperaba", () => {
    const explicar = crearLeccion("modelo", conTodo).pasos[0]!;
    assert.equal(reaccion(explicar, conTodo, chat), undefined);
    assert.match(reaccion(explicar, conTodo, enEl("ajustes"))!, /settings/);
    assert.match(reaccion(explicar, conTodo, enEl("permiso"))!, /read needs your permission/);
    // La lista de modelos es lo que espera el paso de elegir: no la comenta.
    const elegir = crearLeccion("modelo", conTodo).pasos[3]!;
    assert.equal(reaccion(elegir, conTodo, enEl("modelos")), undefined);
    for (const idioma of IDIOMAS) {
        ponerIdioma(idioma);
        for (const pantalla of ["login", "modelos", "razonamiento", "ajustes", "sesiones", "arbol", "mcp", "comandos", "atajos", "permiso", "otra"] as const) {
            assert.ok(reaccion(explicar, sinNada, enEl(pantalla))!.length > 10, `${idioma} ${pantalla}`);
        }
    }
});

test("cada comando conocido dice qué pantalla abre", async () => {
    const { pantallaDeComando } = await import("../../src/extensiones/ayuda/pantalla.ts");
    assert.equal(pantallaDeComando("/login"), "login");
    assert.equal(pantallaDeComando(" /login anthropic"), "login");
    assert.equal(pantallaDeComando("model"), "modelos");
    assert.equal(pantallaDeComando("/settings"), "ajustes");
    assert.equal(pantallaDeComando("/new"), undefined);
    assert.equal(pantallaDeComando("hola"), undefined);
});
