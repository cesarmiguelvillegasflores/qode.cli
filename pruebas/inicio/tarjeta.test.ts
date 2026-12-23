import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { LOGO } from "../../src/extensiones/inicio/logo.ts";
import { PET } from "../../src/comun/pet.ts";
import { dibujarTarjeta, zonasDeTarjeta } from "../../src/extensiones/inicio/tarjeta.ts";
import type { Datos } from "../../src/extensiones/inicio/tarjeta.ts";

const DATOS: Datos = {
    version: "1.0.0",
    atajos: [
        { id: "commands", tecla: "/", accion: "commands" },
        { id: "stop", tecla: "escape", accion: "stop" },
        { id: "model", tecla: "ctrl+l", accion: "model" },
        { id: "exit", tecla: "ctrl+d", accion: "exit" },
    ],
};

function dibujar(ancho: number, alto: number, datos = DATOS) {
    return dibujarTarjeta(datos, ancho, alto, (_color, texto) => texto);
}

const contiene = (lineas: string[], bloque: string[]) =>
    bloque.every((linea) => lineas.some((l) => l.includes(linea)));

test("muestra la mascota a la izquierda del logo, sin bordes", () => {
    const lineas = dibujar(120, 40);
    assert.ok(contiene(lineas, LOGO));
    assert.ok(contiene(lineas, PET));
    const linea = lineas.find((l) => l.includes(LOGO[2]!))!;
    const pet = PET.find((p) => p.trim() !== "" && linea.includes(p))!;
    assert.ok(linea.indexOf(pet) < linea.indexOf(LOGO[2]!));
    assert.doesNotMatch(lineas.join(""), /[│─╭╮╰╯]/);
    assert.match(lineas.at(-1)!, /v1\.0\.0 · \/ commands · escape stop · ctrl\+l model · ctrl\+d exit/);
});

test("centra el dibujo y el pie", () => {
    const lineas = dibujar(120, 40).filter((l) => l.trim() !== "");
    const antes = Math.min(...lineas.slice(0, -1).map((l) => l.length - l.trimStart().length));
    const despues = Math.min(...lineas.slice(0, -1).map((l) => l.length - l.trimEnd().length));
    assert.ok(Math.abs(antes - despues) <= 1, `${antes} frente a ${despues}`);
    const pie = lineas.at(-1)!;
    assert.ok(Math.abs((pie.length - pie.trimStart().length) - (pie.length - pie.trimEnd().length)) <= 1);
});

test("centra en vertical lo que dibuja", () => {
    for (const alto of [14, 15, 30, 31]) {
        const lineas = dibujar(120, alto);
        const arriba = lineas.findIndex((l) => l.trim() !== "");
        const abajo = alto - lineas.length;
        assert.ok(arriba === abajo || arriba === abajo - 1, `alto ${alto}: ${arriba} y ${abajo}`);
    }
    const titulo = dibujar(120, 9);
    assert.equal(titulo.findIndex((l) => l.trim() !== ""), 4);
});

test("sin sitio muestra solo el nombre", () => {
    // El dibujo, la línea en blanco, el pie y una línea de aire a cada lado.
    const alto = Math.max(PET.length, LOGO.length) + 4;
    assert.ok(contiene(dibujar(120, alto), PET));
    assert.deepEqual(
        dibujar(120, alto - 1).map((l) => l.trim()).filter((l) => l !== ""),
        ["qode.cli v1.0.0"],
    );

    // La mascota, la separación y el logo.
    const ancho = visibleWidth(PET[0]!) + 4 + visibleWidth(LOGO[0]!);
    assert.ok(contiene(dibujar(ancho, 40), PET));
    assert.deepEqual(
        dibujar(ancho - 1, 40).map((l) => l.trim()).filter((l) => l !== ""),
        ["qode.cli v1.0.0"],
    );
});

test("nunca supera el ancho ni el alto", () => {
    const pintar = (_color: string, texto: string) => `\u001b[31m${texto}\u001b[39m`;
    const largos = { version: "10.20.30-beta.40", atajos: DATOS.atajos };
    for (const datos of [DATOS, largos]) {
        for (let ancho = 1; ancho <= 140; ancho++) {
            for (const alto of [5, 11, 40]) {
                const lineas = dibujarTarjeta(datos, ancho, alto, pintar);
                assert.ok(lineas.length <= Math.max(alto, 1), `${ancho}×${alto}: demasiado alto`);
                assert.ok(Math.max(...lineas.map(visibleWidth)) <= ancho, `${ancho}×${alto}: se sale`);
            }
        }
    }
});

test("muestra los atajos que quepan enteros", () => {
    const version = "10.20.30-beta.40+compilacion.1234";
    const texto = dibujar(80, 40, { ...DATOS, version }).join("\n");
    assert.match(texto, /v10\.20\.30-beta\.40\+compilacion\.1234 · \/ commands/);
    assert.doesNotMatch(texto, /ctrl\+d/);
});

test("las zonas señalan la mascota y los atajos que se ven", () => {
    for (const [ancho, alto] of [[120, 40], [60, 20], [50, 14]] as const) {
        const lineas = dibujar(ancho, alto);
        for (const { id, fila, col, ancho: medida, alto: filas } of zonasDeTarjeta(DATOS, ancho, alto)) {
            const trozo = lineas[fila]!.slice(col, col + medida);
            if (id === "mascota") {
                assert.equal(filas, PET.length);
                assert.equal(trozo, PET[0]);
            } else if (id === "logo") {
                // El logo solo, centrado: donde estará durante el recorrido.
                assert.equal(filas, LOGO.length);
                assert.equal(dibujar(ancho, alto, { ...DATOS, mascota: "solo-logo" })[fila]!.slice(col, col + medida), LOGO[0]);
            } else {
                assert.equal(trozo, `${DATOS.atajos.find((a) => id === `atajo:${a.id}`)!.tecla} ${id.slice(6)}`);
            }
        }
    }
    assert.deepEqual(zonasDeTarjeta(DATOS, 120, 5), []);
});

test("durante el recorrido deja el hueco de la mascota o centra el logo solo", () => {
    const completa = dibujar(120, 40);
    const zonas = zonasDeTarjeta(DATOS, 120, 40);
    const mascota = zonas.find(({ id }) => id === "mascota")!;
    const logo = zonas.find(({ id }) => id === "logo")!;

    const hueco = dibujar(120, 40, { ...DATOS, mascota: "sin-mascota" });
    assert.equal(hueco.length, completa.length);
    hueco.forEach((linea, i) => {
        // Lo mismo, con espacios donde estaba la mascota.
        const sinMascota = completa[i]!.slice(0, mascota.col) + " ".repeat(mascota.ancho) + completa[i]!.slice(mascota.col + mascota.ancho);
        assert.equal(linea, i >= mascota.fila && i < mascota.fila + mascota.alto ? sinMascota : completa[i]);
    });
    assert.doesNotMatch(hueco.join("\n"), /▛/);

    const solo = dibujar(120, 40, { ...DATOS, mascota: "solo-logo" });
    assert.equal(solo.length, completa.length);
    assert.equal(solo.at(-1), completa.at(-1));
    LOGO.forEach((linea, i) => assert.equal(solo[logo.fila + i]!.slice(logo.col, logo.col + logo.ancho), linea));
    assert.ok(Math.abs(logo.col - (120 - logo.col - logo.ancho)) <= 1, "centrado");
    assert.doesNotMatch(solo.join("\n"), /▛/);

    // Las zonas no dependen del estado: la mascota sabe siempre adonde volver.
    for (const estado of ["sin-mascota", "solo-logo"] as const) {
        assert.deepEqual(zonasDeTarjeta({ ...DATOS, mascota: estado }, 120, 40), zonas);
    }
});
