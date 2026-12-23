import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { LOGO } from "../../src/extensiones/inicio/logo.ts";
import { PET } from "../../src/comun/pet.ts";
import { dibujarTarjeta, zonasDeTarjeta } from "../../src/extensiones/inicio/tarjeta.ts";
import type { Datos } from "../../src/extensiones/inicio/tarjeta.ts";

const DATOS: Datos = {
    version: "1.0.0",
    info: [
        { etiqueta: "VERSION", valor: "v1.0.0" },
        { etiqueta: "PATH", valor: "~/Projects/qode", recorte: "inicio" },
        { etiqueta: "GIT", valor: "dev" },
        { etiqueta: "TOOLS", valor: "7 active" },
    ],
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
});

test("debajo, el resumen en dos columnas alineadas", () => {
    const resumen = dibujar(120, 40).slice(-4).map((l) => l.trim());
    assert.deepEqual(resumen, [
        "VERSION  v1.0.0               /        commands",
        "PATH     ~/Projects/qode      escape   stop",
        "GIT      dev                  ctrl+l   model",
        "TOOLS    7 active             ctrl+d   exit",
    ]);
    // Todas las filas empiezan en la misma columna.
    const lineas = dibujar(120, 40).slice(-4);
    assert.equal(new Set(lineas.map((l) => l.length - l.trimStart().length)).size, 1);
});

test("recorta la ruta por el principio para que quepa", () => {
    const ruta = `~/${"carpeta/".repeat(20)}final`;
    const datos = { ...DATOS, info: DATOS.info.map((d) => (d.etiqueta === "PATH" ? { ...d, valor: ruta } : d)) };
    const lineas = dibujar(80, 40, datos);
    const fila = lineas.find((l) => l.includes("PATH"))!;
    assert.ok(visibleWidth(fila) <= 80);
    assert.match(fila, /PATH {5}…[a-z/]*final {6}escape {3}stop/);
});

test("centra el dibujo y el resumen", () => {
    const lineas = dibujar(120, 40).filter((l) => l.trim() !== "").slice(0, -4);
    const antes = Math.min(...lineas.map((l) => l.length - l.trimStart().length));
    const despues = Math.min(...lineas.map((l) => l.length - l.trimEnd().length));
    assert.ok(Math.abs(antes - despues) <= 1, `${antes} frente a ${despues}`);
    // El resumen, como bloque: sus filas miden lo mismo con el relleno.
    const resumen = zonasDeTarjeta(DATOS, 120, 40).find(({ id }) => id === "resumen")!;
    assert.ok(Math.abs(resumen.col - (120 - resumen.col - resumen.ancho)) <= 1);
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
    // El dibujo, la línea en blanco, las 4 filas del resumen y una línea de
    // aire a cada lado.
    const alto = Math.max(PET.length, LOGO.length) + 7;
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
    const largos = {
        ...DATOS,
        version: "10.20.30-beta.40",
        info: DATOS.info.map((d) => ({ ...d, valor: d.valor.repeat(20) })),
    };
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

test("las zonas señalan la mascota, el resumen y cada atajo en su fila", () => {
    for (const [ancho, alto] of [[120, 40], [80, 20], [200, 17]] as const) {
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
            } else if (id === "resumen") {
                assert.equal(filas, 4);
                assert.deepEqual(lineas.slice(fila, fila + filas).map((l) => l.slice(col, col + medida).trim()), lineas.slice(-4).map((l) => l.trim()));
            } else {
                const i = DATOS.atajos.findIndex((a) => id === `atajo:${a.id}`);
                const { tecla, accion } = DATOS.atajos[i]!;
                assert.match(trozo, new RegExp(`^${tecla.replace(/[+/]/g, "\\$&")} +${accion}$`));
                assert.equal(fila, zonasDeTarjeta(DATOS, ancho, alto).find((z) => z.id === "atajo:commands")!.fila + i);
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
