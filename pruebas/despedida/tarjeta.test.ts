import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { ponerIdioma } from "../../src/comun/idioma.ts";
import { ANCHO_PET, PET } from "../../src/comun/pet.ts";
import { dibujarDespedida } from "../../src/extensiones/despedida/tarjeta.ts";
import type { Resumen } from "../../src/extensiones/despedida/tarjeta.ts";

const RESUMEN: Resumen = {
    titulo: "Arreglar el login",
    duracion: 42 * 60_000,
    mensajes: 8,
    herramientas: 1,
    modelo: "claude-opus-5-6",
    consumo: { costo: 0.412, entrada: 182_000, salida: 9_300 },
    carpeta: "~/Projects/qode_cli",
    rama: "main",
    comando: "qode --session 0199aaaa-bbbb-7ccc-8ddd-eeeeffff0001",
};
const sinColor = (_color: string, texto: string) => texto;
const dibujar = (resumen: Resumen | undefined, ancho: number) => dibujarDespedida(resumen, ancho, sinColor);

afterEach(() => ponerIdioma("en"));

test("null entero a la izquierda y los datos a su derecha", () => {
    ponerIdioma("es");
    const lineas = dibujar(RESUMEN, 80);
    assert.deepEqual(lineas.slice(1, 8).map((l) => l.slice(0, ANCHO_PET)), PET);
    assert.deepEqual(lineas.slice(1, 8).map((l) => l.slice(ANCHO_PET + 4)), [
        "¡Gracias por usar qode.cli! Hasta pronto.",
        "",
        "SESIÓN     Arreglar el login",
        "DURACIÓN   42m",
        "ACTIVIDAD  8 mensajes · 1 herramienta",
        "MODELO     claude-opus-5-6 · $0.412 · ↑182k ↓9.3k",
        "CARPETA    ~/Projects/qode_cli · main",
    ]);
    assert.deepEqual(lineas.slice(8), ["", "Para retomar esta sesión:", RESUMEN.comando, ""]);
});

test("sale en el idioma de qode", () => {
    const texto = dibujar(RESUMEN, 80).join("\n");
    assert.match(texto, /Thanks for using qode\.cli!/);
    assert.match(texto, /8 messages · 1 tool call\n/);
});

test("sin mensajes, solo null y la despedida", () => {
    const lineas = dibujar(undefined, 80);
    assert.equal(lineas.length, PET.length + 2);
    assert.deepEqual(lineas.slice(1, -1).map((l) => l.slice(0, ANCHO_PET)), PET);
    assert.equal(lineas.filter((l) => visibleWidth(l) > ANCHO_PET).length, 1);
});

test("omite lo que no se sabe", () => {
    const texto = dibujar(
        { ...RESUMEN, titulo: undefined, modelo: undefined, rama: undefined, comando: undefined },
        80,
    ).join("\n");
    assert.doesNotMatch(texto, /SESSION|MODEL|resume|main/);
    assert.match(texto, /FOLDER +~\/Projects\/qode_cli/);
});

test("nada supera la terminal salvo el comando, que no se recorta", () => {
    const largo = {
        ...RESUMEN,
        titulo: "日本語 ".repeat(40),
        carpeta: `~/${"carpeta/".repeat(20)}final`,
        modelo: "modelo-".repeat(20),
    };
    for (let ancho = 20; ancho <= 140; ancho++) {
        for (const linea of dibujar(largo, ancho)) {
            const fija = linea === RESUMEN.comando || linea === "To resume this session:";
            assert.ok(fija || visibleWidth(linea) <= ancho, `${ancho}: ${linea}`);
        }
        assert.ok(dibujar(largo, ancho).includes(RESUMEN.comando!));
    }
});

test("en una terminal estrecha los datos van debajo de null", () => {
    const lineas = dibujar(RESUMEN, 45);
    assert.deepEqual(lineas.slice(1, 8), PET);
    assert.match(lineas[9]!, /^Thanks/);
});

test("de la carpeta se conserva el final y la rama", () => {
    const lineas = dibujar({ ...RESUMEN, carpeta: `~/${"x".repeat(80)}/final` }, 80);
    assert.match(lineas.join("\n"), /FOLDER +…x+\/final · main/);
});

test("escapa las secuencias de control de los datos", () => {
    const texto = dibujar({ ...RESUMEN, titulo: "a\x1b[31mb", rama: "r\x07" }, 80).join("\n");
    assert.doesNotMatch(texto, /[\x1b\x07]/);
});
