import assert from "node:assert/strict";
import { test } from "node:test";
import { esSensible, nombraSensible, ocultarSensibles } from "../../src/extensions/permissions/sensitive.ts";

test("reconoce los archivos que suelen guardar claves", () => {
    for (const ruta of [
        ".env", ".env.local", ".ENV", "config/prod.env", ".envrc", "a/server.pem", "tls.key",
        "~/.ssh/config", "/home/a/.ssh/id_ed25519", "id_rsa", ".npmrc", "/home/a/.aws/credentials",
        "/home/a/.pi/agent/auth.json", "service-account-prod.json", "secrets.yaml", "C:\\a\\.env",
        ".docker/config.json", "/proc/self/environ", ".env/",
    ]) {
        assert.ok(esSensible(ruta), ruta);
    }
    for (const ruta of [
        ".env.example", ".env.local.sample", "src/env.ts", "environment.ts", "id_rsa.pub", "llaves.ts",
        "src/auth.ts", "package.json", "docker/config.json", "keyboard.ts", "secrets.ts", "",
    ]) {
        assert.ok(!esSensible(ruta), ruta);
    }
});

test("reconoce los comandos que los nombran", () => {
    for (const comando of [
        "cat .env", "cat './.env'", 'cat ".en"v', "git show HEAD:.env", "cat<.env", "cat .env*",
        "scp ~/.ssh/id_rsa a:b", "docker run --env-file=.env x", "cat .e\\nv",
    ]) {
        assert.ok(nombraSensible(comando), comando);
    }
    for (const comando of ["npm test", 'grep "process.env" src/a.ts', "cat .env.example", "echo import.meta.env"]) {
        assert.ok(!nombraSensible(comando), comando);
    }
});

test("sin líneas de archivos con claves, la salida de grep no cambia", () => {
    assert.equal(ocultarSensibles("src/a.ts:1: .env:2: x\nNo matches found"), undefined);
    assert.deepEqual(ocultarSensibles("a/.env:1: x"), { texto: "", archivos: ["a/.env"] });
});
