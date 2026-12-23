import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { IDIOMAS, ponerIdioma } from "../../src/comun/idioma.ts";
import { crearLeccion } from "../../src/extensiones/ayuda/lecciones.ts";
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
const sinNada: Info = { skills: [], plantillas: [], teclas: { modelo: "/model", razonamiento: "/thinking" } };

test("cada tema tiene lección, con textos en cada idioma, y termina en el cierre", () => {
    for (const idioma of IDIOMAS) {
        ponerIdioma(idioma);
        for (const info of [conTodo, sinNada]) {
            for (const { id } of TEMAS) {
                const { pasos } = crearLeccion(id, info);
                assert.ok(pasos.length >= 2, id);
                for (const paso of pasos) {
                    const texto = paso.texto(info);
                    assert.ok(texto.length > 10, `${idioma} ${id}`);
                    assert.doesNotMatch(texto, /undefined/, `${idioma} ${id}`);
                    if (paso.zona) {
                        assert.ok(CONOCIDAS.has(paso.zona) || paso.zona.startsWith("comando:"), paso.zona);
                    }
                }
                assert.equal(pasos.at(-1)!.texto(info), textosLecciones().cierre);
            }
        }
    }
});

test("se adaptan a lo que tiene el usuario", () => {
    assert.equal(crearLeccion("skills", conTodo).necesitaModelo, true);
    assert.equal(crearLeccion("skills", sinNada).necesitaModelo, false);
    assert.match(crearLeccion("skills", sinNada).pasos[1]!.texto(sinNada), /don't have skills yet/);
    assert.match(crearLeccion("plantillas", conTodo).pasos[1]!.texto(conTodo), /\/review/);
    assert.match(crearLeccion("modelo", conTodo).pasos[2]!.texto(conTodo), /Press ctrl\+l/);
    assert.match(crearLeccion("agente", conTodo).pasos[2]!.texto(conTodo), /read tool/);
    assert.equal(crearLeccion("agente", sinNada).necesitaModelo, true);
    assert.equal(crearLeccion("modelo", sinNada).necesitaModelo, false);
});
