import assert from "node:assert/strict";
import { test } from "node:test";
import { isSensitive, namesSensitive, hideSensitive } from "../../src/extensions/permissions/sensitive.ts";

test("recognizes the files that usually hold secrets", () => {
    for (const path of [
        ".env", ".env.local", ".ENV", "config/prod.env", ".envrc", "a/server.pem", "tls.key",
        "~/.ssh/config", "/home/a/.ssh/id_ed25519", "id_rsa", ".npmrc", "/home/a/.aws/credentials",
        "/home/a/.pi/agent/auth.json", "service-account-prod.json", "secrets.yaml", "C:\\a\\.env",
        ".docker/config.json", "/proc/self/environ", ".env/",
    ]) {
        assert.ok(isSensitive(path), path);
    }
    for (const path of [
        ".env.example", ".env.local.sample", "src/env.ts", "environment.ts", "id_rsa.pub", "keys.ts",
        "src/auth.ts", "package.json", "docker/config.json", "keyboard.ts", "secrets.ts", "",
    ]) {
        assert.ok(!isSensitive(path), path);
    }
});

test("recognizes the commands that name them", () => {
    for (const command of [
        "cat .env", "cat './.env'", 'cat ".en"v', "git show HEAD:.env", "cat<.env", "cat .env*",
        "scp ~/.ssh/id_rsa a:b", "docker run --env-file=.env x", "cat .e\\nv",
    ]) {
        assert.ok(namesSensitive(command), command);
    }
    for (const command of ["npm test", 'grep "process.env" src/a.ts', "cat .env.example", "echo import.meta.env"]) {
        assert.ok(!namesSensitive(command), command);
    }
});

test("without lines from files with secrets, grep's output does not change", () => {
    assert.equal(hideSensitive("src/a.ts:1: .env:2: x\nNo matches found"), undefined);
    assert.deepEqual(hideSensitive("a/.env:1: x"), { text: "", files: ["a/.env"] });
});
