import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { celdasLlenas, dibujarLinea, formatearCosto, formatearRestante, zonasDeLinea } from "../../src/extensiones/barra/linea.ts";
import type { Datos } from "../../src/extensiones/barra/linea.ts";

const DATOS: Datos = {
    carpeta: "~/Projects/qode_cli",
    rama: "main",
    cambio: { ruta: "src/cli.ts", agregadas: 12, borradas: 3 },
    modelo: "claude-opus-5-5",
    nivel: "high",
};

function dibujar(datos: Datos, ancho: number) {
    return dibujarLinea(datos, ancho, (_color, texto) => texto);
}

test("muestra todos los datos en orden", () => {
    assert.equal(
        dibujar(DATOS, 120),
        " qode.cli · ~/Projects/qode_cli · main · src/cli.ts +12 -3 · claude-opus-5-5 high",
    );
});

test("omite lo que no hay", () => {
    assert.equal(dibujar({ carpeta: "/tmp" }, 80), " qode.cli · /tmp · no model");
    assert.equal(
        dibujar({ carpeta: "/tmp", modelo: "m", cambio: { ruta: "foto.png" } }, 80),
        " qode.cli · /tmp · foto.png · m",
    );
    assert.equal(
        dibujar({ carpeta: "/tmp", modelo: "m", cambio: { ruta: "n.ts", agregadas: 4 } }, 80),
        " qode.cli · /tmp · n.ts +4 · m",
    );
});

test("acorta primero las rutas por el inicio", () => {
    const largos = { ...DATOS, carpeta: `~/${"carpeta/".repeat(10)}final` };
    const linea = dibujar(largos, 80);
    assert.equal(visibleWidth(linea), 80);
    assert.match(linea, /qode\.cli · …\S*final · main · src\/cli\.ts \+12 -3 · claude-opus-5-5 high$/);
});

test("quita el archivo, la rama y la carpeta cuando acortar no basta", () => {
    // Sin el archivo la carpeta vuelve a caber entera.
    assert.equal(dibujar(DATOS, 64), " qode.cli · ~/Projects/qode_cli · main · claude-opus-5-5 high");
    assert.equal(dibujar(DATOS, 54), " qode.cli · …ts/qode_cli · main · claude-opus-5-5 high");
    assert.equal(dibujar(DATOS, 49), " qode.cli · …ects/qode_cli · claude-opus-5-5 high");
    assert.equal(dibujar(DATOS, 44), " qode.cli · claude-opus-5-5 high");
    assert.equal(dibujar(DATOS, 20), " qode.cli");
    assert.equal(dibujar(DATOS, 3), " q…");
});

test("ninguna línea supera el ancho", () => {
    const raros: Datos = {
        carpeta: `~/${"日本語/".repeat(30)}final`,
        rama: "rama-".repeat(40),
        cambio: { ruta: "👍/".repeat(50), agregadas: 1, borradas: 2 },
        modelo: "模型".repeat(30),
        nivel: "xhigh",
    };
    for (let ancho = 0; ancho <= 200; ancho++) {
        for (const datos of [DATOS, raros]) {
            assert.ok(visibleWidth(dibujar(datos, ancho)) <= ancho, `ancho ${ancho}`);
        }
    }
});

test("escapa los caracteres de control", () => {
    const linea = dibujar({ carpeta: "/tmp", rama: "a\u001b[2Kb", modelo: "m" }, 80);
    assert.match(linea, /a\\u001b\[2Kb/);
});

test("las zonas coinciden con lo dibujado", () => {
    for (const ancho of [120, 60, 30, 12, 3]) {
        const linea = dibujar(DATOS, ancho);
        const zonas = zonasDeLinea(DATOS, ancho);
        for (const { fila, col, ancho: medida, alto } of zonas) {
            assert.equal(fila, 0);
            assert.equal(alto, 1);
            const trozo = linea.slice(col, col + medida);
            assert.equal(trozo.trim(), trozo);
            assert.notEqual(trozo, "");
            // Los lados del marco caen en espacios o fuera de la línea.
            assert.match(linea[col - 1] ?? " ", / /);
            assert.match(linea[col + medida] ?? " ", / /);
        }
    }
    assert.deepEqual(
        zonasDeLinea(DATOS, 120).map(({ id }) => id),
        ["qode", "carpeta", "rama", "cambio", "modelo"],
    );
    assert.deepEqual(zonasDeLinea(DATOS, 1), []);
});

const AHORA = Date.UTC(2026, 11, 23, 20, 0, 0);
const CON_CONSUMO: Datos = {
    ...DATOS,
    consumo: {
        contexto: 6,
        costo: 0,
        uso: {
            ventanas: [
                { nombre: "5h", porcentaje: 72, reinicio: AHORA + 2 * 3_600_000 + 13 * 60_000 },
                { nombre: "7d", porcentaje: 91 },
            ],
        },
        ahora: AHORA,
    },
};

test("pone el consumo a la derecha, con un margen", () => {
    const linea = dibujar(CON_CONSUMO, 180);
    assert.equal(visibleWidth(linea), 180);
    assert.match(linea, /^ qode\.cli · ~\/Projects\/qode_cli · main · src\/cli\.ts \+12 -3 · claude-opus-5-5 high {3,}/);
    assert.match(linea, / ctx ■■■■■■■■ 6% ◇ \$0\.000 ◇ 5h ■■■■■■■■ 72% 2h13m ◇ 7d ■■■■■■■■ 91%⚠ $/);
});

test("pinta las celdas llenas con el degradado y las vacías apagadas", () => {
    const colores: unknown[] = [];
    dibujarLinea({ carpeta: "/tmp", modelo: "m", consumo: { contexto: 50, costo: 0, ahora: AHORA } }, 120, (color, texto) => {
        if (texto === "■" || texto.endsWith("%")) colores.push(color);
        return texto;
    });
    // Cuatro celdas llenas en su punto del degradado, cuatro vacías y el 50 %.
    assert.deepEqual(colores, [0.0625, 0.1875, 0.3125, 0.4375, ...Array(4).fill("scrollbarTrack"), 0.5]);
});

test("sin límite muestra lo gastado, sin nombre de ventana dice uso, y sin dato lo omite", () => {
    assert.match(
        dibujar({ carpeta: "/tmp", modelo: "m", consumo: { contexto: null, costo: 0.5, uso: { gastado: 3 }, ahora: AHORA } }, 80),
        / ctx \? ◇ \$0\.500 ◇ usage \$3\.000 $/,
    );
    assert.match(
        dibujar({ carpeta: "/tmp", modelo: "m", consumo: { contexto: 0, costo: 0, uso: { ventanas: [{ porcentaje: 25 }] }, ahora: AHORA } }, 80),
        / usage ■{8} 25% $/,
    );
    assert.match(dibujar({ carpeta: "/tmp", modelo: "m", consumo: { contexto: 0, costo: 0, ahora: AHORA } }, 80), /\$0\.000 $/);
});

test("al faltar sitio quita el archivo, luego las barras y luego más segmentos", () => {
    assert.equal(
        dibujar(CON_CONSUMO, 140),
        " qode.cli · ~/Projects/qode_cli · main · claude-opus-5-5 high           ctx ■■■■■■■■ 6% ◇ $0.000 ◇ 5h ■■■■■■■■ 72% 2h13m ◇ 7d ■■■■■■■■ 91%⚠ ",
    );
    assert.equal(
        dibujar(CON_CONSUMO, 110),
        " qode.cli · ~/Projects/qode_cli · main · claude-opus-5-5 high              ctx 6% ◇ $0.000 ◇ 5h 72% ◇ 7d 91%⚠ ",
    );
    // Caen la rama y el costo, y se acorta la carpeta.
    assert.equal(dibujar(CON_CONSUMO, 80), " qode.cli · …ojects/qode_cli · claude-opus-5-5 high   ctx 6% ◇ 5h 72% ◇ 7d 91%⚠ ");
    assert.equal(dibujar(CON_CONSUMO, 20), " qode.cli");
});

test("con consumo, ninguna línea supera el ancho y las zonas coinciden", () => {
    for (let ancho = 0; ancho <= 200; ancho++) {
        const linea = dibujar(CON_CONSUMO, ancho);
        assert.ok(visibleWidth(linea) <= ancho, `ancho ${ancho}`);
        for (const { col, ancho: medida } of zonasDeLinea(CON_CONSUMO, ancho)) {
            const trozo = [...linea].slice(col, col + medida).join("");
            assert.equal(trozo.trim(), trozo);
            assert.notEqual(trozo, "");
        }
    }
    assert.deepEqual(
        zonasDeLinea(CON_CONSUMO, 200).map(({ id }) => id),
        ["qode", "carpeta", "rama", "cambio", "modelo", "contexto", "costo", "uso"],
    );
    const [uso] = zonasDeLinea(CON_CONSUMO, 200).filter(({ id }) => id === "uso");
    assert.equal(uso && uso.col + uso.ancho, 199);
});

test("las celdas redondean entre 0 y 8, el costo sus decimales y el reinicio se acorta", () => {
    assert.deepEqual([0, 6, 10, 50, 100, 140, -5].map(celdasLlenas), [0, 0, 1, 4, 8, 8, 0]);
    assert.deepEqual([0, 1.23456, 12.5].map(formatearCosto), ["$0.000", "$1.235", "$12.50"]);
    assert.deepEqual(
        [30_000, 45 * 60_000, 2 * 3_600_000 + 5 * 60_000, 3 * 86_400_000 + 4 * 3_600_000].map(formatearRestante),
        ["1m", "45m", "2h05m", "3d4h"],
    );
});
