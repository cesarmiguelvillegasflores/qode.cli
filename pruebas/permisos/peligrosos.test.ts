import assert from "node:assert/strict";
import { test } from "node:test";
import { esPeligroso } from "../../src/extensiones/permisos/peligrosos.ts";

const PELIGROSOS = [
    "sudo pacman -Syu",
    "rm -rf x",
    "r''m -r x",
    "rm \\\n-rf x",
    "git push -f",
    "git push origin +main",
    "git reset --hard",
    "git reset HEAD~1 --hard",
    "git reset --har",
    "git -C otra reset --hard",
    'git -C "mi carpeta" reset --hard',
    "git -C mi\\ carpeta clean -fd",
    "git --no-pager -c a=b clean -fd",
    "git clean -fd",
    'bash -c "git clean -fd"',
    "cd x && git clean -fdx",
    "find . -delete",
    "find . -name '*.log' -delete",
    "find . -exec rm {} +",
    "find . -execdir sh -c 'rm $1' _ {} \\;",
    "git push --mirror",
    "git push --delete origin rama",
    "git push origin --delete rama",
    "git push -d origin rama",
    "git push origin :rama",
    "git push --prune origin",
];

const NORMALES = [
    "ls -la",
    "rm archivo.txt",
    "git status",
    "git push",
    "git push -u origin rama",
    "git push origin HEAD:main",
    "git push --dry-run",
    "git reset --soft HEAD~1",
    "git reset --help",
    'git commit -m "clean up"',
    "git status && npm run clean",
    "find . -name '*.ts'",
    "find . -exec grep hola {} +",
];

for (const comando of PELIGROSOS) {
    test(`es peligroso: ${JSON.stringify(comando)}`, () => {
        assert.equal(esPeligroso(comando), true);
    });
}

for (const comando of NORMALES) {
    test(`es normal: ${JSON.stringify(comando)}`, () => {
        assert.equal(esPeligroso(comando), false);
    });
}
