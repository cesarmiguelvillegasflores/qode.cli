import assert from "node:assert/strict";
import { test } from "node:test";
import { systemLanguage } from "../../src/extensions/language/system.ts";

test("recognizes Spanish in its variants; the rest is English", () => {
    for (const LANG of ["es", "es_PE.UTF-8", "es-ES", "es.UTF-8", "ES_mx"]) {
        assert.equal(systemLanguage({ LANG }), "es", LANG);
    }
    for (const LANG of ["en_US.UTF-8", "C", "POSIX", "fr_FR", "est_EE"]) {
        assert.equal(systemLanguage({ LANG }), "en", LANG);
    }
});

test("respects the variables' priority, and without them uses the detected one", () => {
    assert.equal(systemLanguage({ LC_ALL: "es_ES", LC_MESSAGES: "en_US", LANG: "en_US" }), "es");
    assert.equal(systemLanguage({ LC_ALL: "", LC_MESSAGES: "es_ES", LANG: "en_US" }), "es");
    assert.equal(systemLanguage({}, "es-MX"), "es");
    assert.equal(systemLanguage({}, "en-US"), "en");
});
