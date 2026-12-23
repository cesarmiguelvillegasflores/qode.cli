import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { PET } from "../../src/extensiones/inicio/pet.ts";
import { dibujarTarjeta } from "../../src/extensiones/inicio/tarjeta.ts";
import type { Datos } from "../../src/extensiones/inicio/tarjeta.ts";

const DATOS: Datos = {
    version: "1.0.0",
    proveedor: "Anthropic",
    modelo: "claude-opus-5-5 · medium",
    carpeta: "~/Projects/qode_cli",
    rama: "main",
    atajos: [
        { tecla: "/", accion: "commands" },
        { tecla: "escape", accion: "stop" },
        { tecla: "ctrl+l", accion: "model" },
        { tecla: "ctrl+d", accion: "exit" },
    ],
};

const LARGOS: Datos = {
    ...DATOS,
    version: "10.20.30-beta.40",
    proveedor: "proveedor ".repeat(20),
    modelo: "模型👍".repeat(20),
    carpeta: `~/${"日本語/".repeat(30)}final`,
    rama: "rama-".repeat(40),
};

function dibujar(datos: Datos, ancho: number) {
    return dibujarTarjeta(datos, ancho, (_color, texto) => texto);
}

test("muestra la mascota y todos los datos", () => {
    const lineas = dibujar(DATOS, 80);
    assert.equal(lineas.length, PET.length + 2);
    PET.forEach((linea, i) => assert.ok(lineas[i + 1]?.includes(linea)));
    assert.match(lineas[1] ?? "", /qode v1\.0\.0/);
    assert.match(lineas[2] ?? "", /Provider {2}Anthropic/);
    assert.match(lineas[3] ?? "", /Model {5}claude-opus-5-5 · medium/);
    assert.match(lineas[4] ?? "", /Folder {4}~\/Projects\/qode_cli/);
    assert.match(lineas[5] ?? "", /Branch {4}main/);
    assert.match(
        lineas[7] ?? "",
        /\/ commands · escape stop · ctrl\+l model · ctrl\+d exit/,
    );
});

test("nunca supera el ancho y mantiene alineado el marco", () => {
    const pintar = (_color: string, texto: string) => `\u001b[31m${texto}\u001b[39m`;
    for (const datos of [DATOS, LARGOS]) {
        for (let ancho = 1; ancho <= 120; ancho++) {
            const lineas = dibujarTarjeta(datos, ancho, pintar);
            const anchos = new Set(lineas.map(visibleWidth));
            assert.equal(anchos.size, 1, `marco desalineado con ancho ${ancho}`);
            assert.ok(Math.max(...anchos) <= ancho, `se sale con ancho ${ancho}`);
        }
    }
});

test("la mascota sale entera o no sale", () => {
    for (let ancho = 1; ancho <= 120; ancho++) {
        const texto = dibujar(LARGOS, ancho).join("\n");
        const visibles = PET.filter((linea) => texto.includes(linea)).length;
        assert.equal(visibles, ancho >= 50 ? PET.length : 0, `ancho ${ancho}`);
    }
});

test("sin modelo ni rama omite esas filas y conserva la mascota", () => {
    const lineas = dibujar({ version: "1.0.0", carpeta: "/x", atajos: [] }, 80);
    const texto = lineas.join("\n");
    assert.equal(lineas.length, PET.length + 2);
    assert.match(texto, /Model {5}none · use \/login/);
    assert.doesNotMatch(texto, /Provider|Branch/);
});

test("de una carpeta larga conserva el final", () => {
    assert.match(dibujar(LARGOS, 60).join("\n"), /Folder {4}….*\/final/);
});

test("escapa los caracteres de control de los datos", () => {
    const malo = "a\u001b[2K\n\u202eb";
    const datos = { ...DATOS, proveedor: malo, modelo: malo, carpeta: malo, rama: malo };
    const lineas = dibujar(datos, 80);
    assert.equal(lineas.length, PET.length + 2);
    assert.doesNotMatch(lineas.join(""), /[\u001b\n\u202e]/);
});
