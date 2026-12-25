import assert from "node:assert/strict";
import { test } from "node:test";
import { leerLineas } from "../../src/extensiones/cambios/diff.ts";
import { LectorDePartes, crearPeticion } from "../../src/extensiones/cambios/explicacion.ts";

test("lee cada nube según llega, con las filas de las que habla", () => {
    const lector = new LectorDePartes(20);
    assert.deepEqual(lector.agregar("[-] En resu"), []);
    assert.deepEqual(lector.agregar("men.\n[3-5] Cambia **esto**.\n- [7]: Y "), [
        { texto: "En resumen.", tramo: undefined },
        { texto: "Cambia esto.", tramo: { desde: 2, hasta: 4 } },
    ]);
    assert.deepEqual(lector.agregar("esto.\n\nSigue.\n"), [
        { texto: "Y esto.", tramo: { desde: 6, hasta: 6 } },
        { texto: "Sigue.", tramo: { desde: 6, hasta: 6 } },
    ]);
    assert.deepEqual(lector.agregar("[18-99] Se pasa."), []);
    assert.deepEqual(lector.terminar(), [{ texto: "Se pasa.", tramo: { desde: 17, hasta: 19 } }]);
    assert.deepEqual(lector.terminar(), []);
});

test("unas filas que no existen no se señalan, y sin marca también vale", () => {
    const leer = (texto: string) => new LectorDePartes(5).agregar(`${texto}\n`);
    for (const marca of ["[0-2]", "[9]", "[4-2]"]) {
        assert.deepEqual(leer(`${marca} Hola.`), [{ texto: "Hola.", tramo: undefined }]);
    }
    assert.deepEqual(leer("Hola."), [{ texto: "Hola.", tramo: undefined }]);
    assert.deepEqual(leer("```"), []);
});

test("lo largo va en varias nubes sin perder nada", () => {
    const frases = Array.from({ length: 12 }, (_, i) => `Esta es la frase número ${i} de la explicación.`).join(" ");
    const palabras = "palabra ".repeat(80).trim();
    for (const texto of [frases, palabras]) {
        const partes = new LectorDePartes(5).agregar(`[1] ${texto}\n`);
        assert.ok(partes.length > 1);
        assert.ok(partes.every((parte) => parte.texto.length <= 240 && parte.tramo?.desde === 0));
        assert.equal(partes.map((parte) => parte.texto).join(" "), texto);
    }
});

test("manda el archivo numerado, lo señalado, lo que se pidió y el idioma", () => {
    const lineas = leerLineas(["@@ -1,2 +1,2 @@", " a", "-b", "+c"]).slice(1);
    const base = { archivo: { ruta: "a.ts", tipo: "modificado" as const }, lineas, idioma: "es" as const };
    const { sistema, mensaje } = crearPeticion({
        ...base,
        senalado: { desde: 1, hasta: 2 },
        peticiones: [{ usuario: "Cambia b por c", agente: "Voy" }],
    });
    assert.match(sistema, /Write in Spanish/);
    assert.match(mensaje, /<file>\n1 {3}a\n2 - b\n3 \+ c\n<\/file>/);
    assert.match(mensaje, /rows 2-3[^]*$/);
    assert.match(mensaje, /User: Cambia b por c\nAgent: Voy/);
    assert.match(crearPeticion({ ...base, peticiones: [] }).mensaje, /not known who made/);
    const pregunta = { texto: "¿Por qué?", antes: "Cambió b." };
    assert.match(crearPeticion({ ...base, peticiones: [], pregunta }).mensaje, /<explained>\nCambió b\.[^]*¿Por qué\?$/);
});

test("de un archivo enorme manda los cambios y lo que los rodea, con un tope", () => {
    const linea = "x".repeat(90);
    const lineas = Array.from({ length: 5000 }, (_, i) => ({
        tipo: i === 3000 ? ("mas" as const) : ("igual" as const),
        numero: i + 1,
        texto: linea,
    }));
    const base = { archivo: { ruta: "a.ts", tipo: "modificado" as const }, peticiones: [], idioma: "en" as const };
    const { mensaje } = crearPeticion({ ...base, lineas });
    assert.match(mensaje, /<file>\n…\n2989 {3}x/);
    assert.match(mensaje, /\n3001 \+ x/);
    assert.doesNotMatch(mensaje, /\n3014 /);
    const todas = lineas.map((l) => ({ ...l, tipo: "mas" as const }));
    const { mensaje: cortado } = crearPeticion({ ...base, lineas: todas });
    assert.ok(cortado.length < 45_000);
    assert.match(cortado, /cut: the rest is too long/);
});
