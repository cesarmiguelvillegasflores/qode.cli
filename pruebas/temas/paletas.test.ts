import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { CARPETA_PALETAS } from "../../src/extensiones/temas/catalogo.ts";

interface TemaJson {
    name: string;
    appearance: string;
    vars: Record<string, string>;
    colors: Record<string, string>;
    export: Record<string, string>;
}

const archivos = readdirSync(CARPETA_PALETAS).filter((a) => a.endsWith(".json"));
const temas = archivos.map((archivo) => ({
    archivo,
    tema: JSON.parse(readFileSync(join(CARPETA_PALETAS, archivo), "utf8")) as TemaJson,
}));

// El esquema de Pi no se exporta desde el paquete: se carga por su ruta.
const esquema = pathToFileURL(
    join(
        import.meta.dirname,
        "../../node_modules/@earendil-works/pi-coding-agent/dist/modes/interactive/theme/theme-schema.js",
    ),
).href;
const { validateThemeJson } = await import(esquema);

test("cada tema cumple el esquema de Pi y se llama como su archivo", () => {
    assert.ok(temas.length > 0);
    for (const { archivo, tema } of temas) {
        validateThemeJson(archivo, tema);
        assert.equal(`${tema.name}.json`, archivo);
    }
});

test("todos comparten las mismas variables, colores y export", () => {
    const [primero] = temas;
    assert.ok(primero);
    for (const { archivo, tema } of temas) {
        assert.deepEqual(Object.keys(tema.vars), Object.keys(primero.tema.vars), archivo);
        assert.deepEqual(tema.colors, primero.tema.colors, archivo);
        assert.deepEqual(tema.export, primero.tema.export, archivo);
    }
});

test("los colores y el export solo usan variables, y las variables son hex", () => {
    for (const { archivo, tema } of temas) {
        for (const valor of [...Object.values(tema.colors), ...Object.values(tema.export)]) {
            assert.ok(valor in tema.vars, `${archivo}: ${valor}`);
        }
        for (const valor of Object.values(tema.vars)) {
            assert.match(valor, /^#[0-9a-f]{6}$/, archivo);
        }
    }
});

function luminancia(hex: string): number {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a: string, b: string): number {
    const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
    return (claro! + 0.05) / (oscuro! + 0.05);
}

test("el texto se lee sobre el fondo y sobre cada panel", () => {
    const fondos = ["fondo", "fondoMensaje", "fondoSeleccion", "fondoBusqueda", "fondoPendiente", "fondoExito", "fondoError", "fondoPersonal"];
    for (const { archivo, tema } of temas) {
        for (const fondo of fondos) {
            const valor = contraste(tema.vars.texto!, tema.vars[fondo]!);
            assert.ok(valor >= 4.5, `${archivo}: texto sobre ${fondo} = ${valor.toFixed(2)}`);
        }
    }
});

test("la apariencia corresponde al fondo", () => {
    for (const { archivo, tema } of temas) {
        const claro = luminancia(tema.vars.fondo!) > 0.5;
        assert.equal(tema.appearance, claro ? "light" : "dark", archivo);
    }
});
