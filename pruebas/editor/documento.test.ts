import assert from "node:assert/strict";
import { test } from "node:test";
import { Documento } from "../../src/extensiones/editor/documento.ts";

const RAROS = [
    "", "a", "a\n", "\n\n", "\ta\r\nb\nc\rd\r\n", "\ufeffhola\n", "sin salto final", "👩‍👩‍👧 e\u0301 日本\n", "\x1b[31m\u202e\n", "a\rb\n\r\r\n",
];

test("sin tocar nada, el archivo queda idéntico", () => {
    for (const contenido of RAROS) {
        const documento = new Documento(contenido);
        assert.equal(documento.contenido(), contenido);
        assert.equal(documento.modificado, false);
    }
});

test("cualquier serie de cambios se deshace y se rehace entera", () => {
    // Siempre la misma serie, para poder repetir un fallo.
    let semilla = 7;
    const azar = (n: number) => (semilla = (semilla * 48271) % 2147483647) % n;
    for (const contenido of RAROS) {
        for (let vuelta = 0; vuelta < 300; vuelta++) {
            const d = new Documento(contenido);
            let lineas = d.total;
            d.alCambiar = (_desde, habia, hay) => (lineas += hay - habia);
            const pasos = [
                () => d.escribir("x"),
                () => d.escribir("ñ 日\r\nz"),
                () => d.saltar(),
                () => d.sangrar(),
                () => d.dessangrar(),
                () => d.borrar("antes"),
                () => d.borrar("despues"),
                () => d.borrar("palabraAntes"),
                () => d.borrar("palabraDespues"),
                () => d.mover("izquierda", azar(2) === 0),
                () => d.mover("palabraDespues", azar(2) === 0),
                () => d.mover("final", azar(2) === 0),
                () => d.moverLineas(azar(5) - 2, azar(2) === 0),
                () => d.seleccionarTodo(),
                () => d.deshacer(),
                () => d.rehacer(),
            ];
            for (let i = 0; i < 25; i++) {
                pasos[azar(pasos.length)]!();
                assert.ok(d.cursor.linea < d.total && d.cursor.col <= d.linea(d.cursor.linea).length);
                assert.equal(lineas, d.total);
            }
            const final = d.contenido();
            let deshechos = 0;
            while (d.deshacer()) deshechos++;
            assert.equal(d.contenido(), contenido);
            assert.equal(d.modificado, false);
            // Lo que ya estaba deshecho antes no cuenta.
            while (deshechos-- > 0) d.rehacer();
            assert.equal(d.contenido(), final);
        }
    }
});

test("lo escrito usa los finales de línea del archivo, y los demás no cambian", () => {
    const d = new Documento("a\r\nb\nc");
    d.escribir("1\n2");
    assert.equal(d.contenido(), "1\r\n2a\r\nb\nc");
});

test("una palabra se deshace de una vez", () => {
    const d = new Documento("");
    for (const letra of "hola mundo") {
        d.escribir(letra);
    }
    d.deshacer();
    assert.equal(d.contenido(), "hola ");
});

test("guardar marca ese estado, aunque después se deshaga", () => {
    const d = new Documento("");
    d.escribir("a");
    const { contenido, confirmar } = d.prepararGuardado();
    // Mientras se guardaba se siguió escribiendo.
    d.escribir("b");
    confirmar();
    assert.equal(contenido, "a");
    assert.equal(d.modificado, true);
    d.deshacer();
    assert.equal(d.modificado, false);
    d.deshacer();
    assert.equal(d.modificado, true);
});

test("la sangría es la del archivo", () => {
    const conTabs = new Documento("a {\n\tb\n}");
    conTabs.irA({ linea: 1, col: 2 }, false);
    conTabs.saltar();
    conTabs.sangrar();
    assert.equal(conTabs.contenido(), "a {\n\tb\n\t\t\n}");

    const conDos = new Documento("a\n  b\n\nc");
    conDos.seleccionarTodo();
    conDos.sangrar();
    assert.equal(conDos.contenido(), "  a\n    b\n\n  c");
    conDos.dessangrar();
    assert.equal(conDos.contenido(), "a\n  b\n\nc");
});

test("el cursor salta los emojis enteros y recuerda su columna", () => {
    const d = new Documento("👩‍👩‍👧x\n\n\tab");
    d.mover("derecha", false);
    assert.equal(d.cursor.col, "👩‍👩‍👧".length);
    d.mover("fin", false);
    d.moverLineas(1, false);
    assert.deepEqual(d.cursor, { linea: 1, col: 0 });
    d.moverLineas(-1, false);
    assert.equal(d.cursor.col, "👩‍👩‍👧x".length);
});
