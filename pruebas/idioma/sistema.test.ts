import assert from "node:assert/strict";
import { test } from "node:test";
import { idiomaDelSistema } from "../../src/extensiones/idioma/sistema.ts";

test("reconoce el español en sus variantes; lo demás es inglés", () => {
    for (const LANG of ["es", "es_PE.UTF-8", "es-ES", "es.UTF-8", "ES_mx"]) {
        assert.equal(idiomaDelSistema({ LANG }), "es", LANG);
    }
    for (const LANG of ["en_US.UTF-8", "C", "POSIX", "fr_FR", "est_EE"]) {
        assert.equal(idiomaDelSistema({ LANG }), "en", LANG);
    }
});

test("respeta la prioridad de las variables, y sin ellas usa el detectado", () => {
    assert.equal(idiomaDelSistema({ LC_ALL: "es_ES", LC_MESSAGES: "en_US", LANG: "en_US" }), "es");
    assert.equal(idiomaDelSistema({ LC_ALL: "", LC_MESSAGES: "es_ES", LANG: "en_US" }), "es");
    assert.equal(idiomaDelSistema({}, "es-MX"), "es");
    assert.equal(idiomaDelSistema({}, "en-US"), "en");
});
