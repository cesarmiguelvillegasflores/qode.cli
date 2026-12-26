import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { PALETTES_FOLDER } from "../../src/extensions/themes/catalog.ts";

interface ThemeJson {
    name: string;
    appearance: string;
    vars: Record<string, string>;
    colors: Record<string, string>;
    export: Record<string, string>;
}

const files = readdirSync(PALETTES_FOLDER).filter((a) => a.endsWith(".json"));
const themes = files.map((file) => ({
    file,
    theme: JSON.parse(readFileSync(join(PALETTES_FOLDER, file), "utf8")) as ThemeJson,
}));

// El esquema de Pi no se exporta desde el paquete: se carga por su ruta.
const scheme = pathToFileURL(
    join(
        import.meta.dirname,
        "../../node_modules/@earendil-works/pi-coding-agent/dist/modes/interactive/theme/theme-schema.js",
    ),
).href;
const { validateThemeJson } = await import(scheme);

test("cada tema cumple el esquema de Pi y se llama como su archivo", () => {
    assert.ok(themes.length > 0);
    for (const { file, theme } of themes) {
        validateThemeJson(file, theme);
        assert.equal(`${theme.name}.json`, file);
    }
});

test("todos comparten las mismas variables, colores y export", () => {
    const [firstOne] = themes;
    assert.ok(firstOne);
    for (const { file, theme } of themes) {
        assert.deepEqual(Object.keys(theme.vars), Object.keys(firstOne.theme.vars), file);
        assert.deepEqual(theme.colors, firstOne.theme.colors, file);
        assert.deepEqual(theme.export, firstOne.theme.export, file);
    }
});

test("los colores y el export solo usan variables, y las variables son hex", () => {
    for (const { file, theme } of themes) {
        for (const value of [...Object.values(theme.colors), ...Object.values(theme.export)]) {
            assert.ok(value in theme.vars, `${file}: ${value}`);
        }
        for (const value of Object.values(theme.vars)) {
            assert.match(value, /^#[0-9a-f]{6}$/, file);
        }
    }
});

function luminance(hex: string): number {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light! + 0.05) / (dark! + 0.05);
}

test("el texto se lee sobre el fondo y sobre cada panel", () => {
    const backgrounds = ["background", "messageBackground", "selectedBackground", "searchBackground", "pendingBackground", "successBackground", "errorBackground", "customBackground"];
    for (const { file, theme } of themes) {
        for (const background of backgrounds) {
            const value = contrast(theme.vars.text!, theme.vars[background]!);
            assert.ok(value >= 4.5, `${file}: texto sobre ${background} = ${value.toFixed(2)}`);
        }
    }
});

test("la apariencia corresponde al fondo", () => {
    for (const { file, theme } of themes) {
        const light = luminance(theme.vars.background!) > 0.5;
        assert.equal(theme.appearance, light ? "light" : "dark", file);
    }
});
