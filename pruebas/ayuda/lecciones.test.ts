import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { IDIOMAS, ponerIdioma } from "../../src/comun/idioma.ts";
import { Historial } from "../../src/extensiones/ayuda/estado.ts";
import type { Estado, Pantalla } from "../../src/extensiones/ayuda/estado.ts";
import { Guion } from "../../src/extensiones/ayuda/guion.ts";
import { crearLeccion } from "../../src/extensiones/ayuda/lecciones.ts";
import { reaccion } from "../../src/extensiones/ayuda/reacciones.ts";
import type { Info } from "../../src/extensiones/ayuda/lecciones.ts";
import { TEMAS } from "../../src/extensiones/ayuda/temas.ts";
import { textosLecciones } from "../../src/extensiones/ayuda/textos-lecciones.ts";

afterEach(() => ponerIdioma("en"));

const CONOCIDAS = new Set(["qode", "carpeta", "modelo", "razonamiento", "editor", "contexto", "menu", "modo"]);

const conTodo: Info = {
    modelo: "sonnet",
    proveedor: "anthropic",
    razona: true,
    skills: ["skill:pdf"],
    plantillas: ["review"],
    herramienta: "read",
    teclas: { modelo: "ctrl+l" },
};
const enEl = (pantalla: Pantalla): Estado => ({ pantalla, chat: "", trabajando: false, modo: "manual", historial: new Historial() });
const chat = enEl("chat");

const sinNada: Info = { razona: false, skills: [], plantillas: [], teclas: { modelo: "/model" } };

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
    assert.match(crearLeccion("agente", conTodo).pasos[3]!.texto(conTodo, chat), /read tool/);
    assert.equal(crearLeccion("agente", sinNada).necesitaModelo, true);
    assert.equal(crearLeccion("modelo", sinNada).necesitaModelo, false);
});

test("los textos cambian con lo que se ve", () => {
    const aqui = crearLeccion("skills", conTodo).pasos[2]!;
    assert.match(aqui.texto(conTodo, enEl("comandos")), /These are your skills/);
    assert.match(aqui.texto(conTodo, chat), /Press Ctrl\+P and type «skill»/);
    const vioMenu = new Historial();
    vioMenu.agregar({ tipo: "pantalla", pantalla: "comandos" });
    assert.match(aqui.texto(conTodo, { ...chat, historial: vioMenu }), /Press Ctrl\+P again/);
    const anadir = crearLeccion("mcp", conTodo).pasos[3]!;
    // Sin mirar: cómo verlos. Si /mcp no abrió nada: no hay servidores.
    assert.match(anadir.texto(conTodo, chat), /Whenever you want to see your servers, type \/mcp/);
    const sinServidores = new Historial();
    sinServidores.agregar({ tipo: "envio", texto: "/mcp" });
    assert.match(anadir.texto(conTodo, { ...chat, historial: sinServidores }), /don't have servers yet/);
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

test("la lección de herramientas pide el modo manual y no promete preguntas en otro", () => {
    const { pasos } = crearLeccion("herramientas", conTodo);
    const manual = pasos.find((p) => /another mode/.test(p.texto(conTodo, chat)))!;
    assert.equal(manual.hecho!(chat), true);
    assert.equal(manual.hecho!({ ...chat, modo: "auto" }), false);
    const textos = (modo: Estado["modo"]) => pasos.map((p) => p.texto(conTodo, { ...chat, modo })).join("\n");
    assert.match(textos("manual"), /that asks you first/);
    for (const modo of ["auto", "plan"] as const) {
        assert.doesNotMatch(textos(modo), /that asks you first|able to say no/);
    }
});

// Lo que null solo puede decir si el usuario hizo algo.
const DA_POR_HECHO =
    /That's it!|See\?|Look:|answers you now|Up there you have|reading the skill|You kept|stay in control|didn't need to ask|These are your skills|Those are the suggestions|don't have servers yet|Press Ctrl\+P again/;

test("saltándolo todo, ninguna lección da por hecho lo que el usuario no hizo", () => {
    for (const info of [conTodo, sinNada]) {
        for (const { id } of TEMAS) {
            const guion = new Guion(crearLeccion(id, info).pasos);
            const dichos: string[] = [];
            for (let vueltas = 0; vueltas < 20 && !guion.terminado; vueltas++) {
                guion.avanzar(chat);
                if (guion.terminado) {
                    break;
                }
                dichos.push(guion.paso!.texto(info, chat));
                guion.saltar();
            }
            assert.ok(guion.terminado, id);
            for (const texto of dichos) {
                assert.doesNotMatch(texto, DA_POR_HECHO, `${id}: ${texto}`);
            }
            // Siempre termina en el cierre.
            assert.equal(dichos.at(-1), textosLecciones().cierre, id);
        }
    }
});

test("en la lección del agente, sin escribir nada no se habla de lo que hace", () => {
    const pasos = crearLeccion("agente", conTodo).pasos;
    const guion = new Guion(pasos);
    guion.seguir();
    guion.saltar();
    guion.avanzar(chat);
    assert.match(guion.paso!.texto(conTodo, chat), /No problem\. Whenever you want/);
    // Si escribió, null comenta cómo trabaja el agente.
    const conEnvio = new Historial();
    conEnvio.agregar({ tipo: "envio", texto: "hola" });
    const otro = new Guion(pasos);
    otro.seguir();
    otro.avanzar({ ...chat, historial: conEnvio });
    assert.match(otro.paso!.texto(conTodo, { ...chat, historial: conEnvio }), /Look:/);
});

test("el resumen de cada lección cuenta lo que pasó de verdad", () => {
    const cambiado = crearLeccion("modelo", conTodo).pasos[4]!;
    const con = (...hechos: Parameters<Historial["agregar"]>[0][]) => {
        const historial = new Historial();
        hechos.forEach((h) => historial.agregar(h));
        return { ...chat, historial };
    };
    assert.match(cambiado.texto(conTodo, con({ tipo: "modelo" })), /sonnet answers you now/);
    assert.match(cambiado.texto(conTodo, con({ tipo: "pantalla", pantalla: "modelos" })), /You kept sonnet/);
    assert.match(cambiado.texto(conTodo, chat), /Whenever you want to change it, press ctrl\+l/);
    const fin = crearLeccion("herramientas", conTodo).pasos.at(-2)!;
    assert.match(fin.texto(conTodo, con({ tipo: "pantalla", pantalla: "permiso" })), /That's how you stay in control/);
    assert.match(fin.texto(conTodo, con({ tipo: "envio", texto: "hola" })), /didn't need to ask/);
    assert.match(fin.texto(conTodo, chat), /In manual mode, when the agent wants to change a file/);
    assert.match(crearLeccion("razonamiento", sinNada).pasos[1]!.texto(sinNada, chat), /doesn't let you choose/);
});

test("si escribe después de saltarse el paso, null vuelve a contar lo que hace el agente", () => {
    const pasos = crearLeccion("agente", conTodo).pasos;
    const guion = new Guion(pasos);
    const historial = new Historial();
    const ahora = { ...chat, historial };
    guion.seguir();
    guion.saltar();
    guion.avanzar(ahora);
    assert.match(guion.paso!.texto(conTodo, ahora), /No problem/);
    historial.agregar({ tipo: "envio", texto: "hola" });
    guion.avanzar(ahora);
    assert.match(guion.paso!.texto(conTodo, ahora), /Look:/);
});

test("cada pie tiene una acción por trozo, en los dos idiomas", async () => {
    const { ACCIONES } = await import("../../src/extensiones/ayuda/clase.ts");
    for (const idioma of IDIOMAS) {
        ponerIdioma(idioma);
        const t = textosLecciones() as unknown as Record<string, string>;
        for (const [clave, acciones] of Object.entries(ACCIONES)) {
            assert.equal(t[clave]!.split(" · ").length, acciones.length, `${idioma} ${clave}`);
        }
    }
});
