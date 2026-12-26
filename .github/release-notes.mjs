// El texto de una versión en GitHub, con lo que dicen de ella los dos registros de
// cambios: node .github/release-notes.mjs 0.5.0
import { readFileSync } from "node:fs";

const version = process.argv[2];

const apartado = (archivo) => {
    const texto = readFileSync(new URL(`../${archivo}`, import.meta.url), "utf8");
    const [, resto] = texto.split(`\n## [${version}] - `);
    if (resto === undefined) {
        throw new Error(`${archivo} no tiene la versión ${version}`);
    }
    // Sin la fecha, que va en la misma línea, ni los enlaces del final.
    const [fecha, ...lineas] = resto.split(/\n## \[|\n\[[\d.]+\]: /)[0].split("\n");
    return { fecha, cuerpo: lineas.join("\n").trim() };
};

const [en, es] = [apartado("CHANGELOG.md"), apartado("CHANGELOG.es.md")];
console.log(`_${en.fecha}_ · [Español](#español)\n\n${en.cuerpo}\n\n---\n\n## Español\n\n${es.cuerpo}`);
