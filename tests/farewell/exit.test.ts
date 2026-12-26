import assert from "node:assert/strict";
import { test } from "node:test";
import { SettingsManager } from "@earendil-works/pi-coding-agent";
import { closeWithoutConversation } from "../../src/extensions/farewell/exit.ts";

test("por defecto Pi no vuelca la conversación, salvo que se elija", () => {
    assert.equal(SettingsManager.inMemory().getFullscreenExitOutput(), "transcript");
    closeWithoutConversation();
    assert.equal(SettingsManager.inMemory().getFullscreenExitOutput(), "resume-hint");
    const picked = SettingsManager.inMemory({ fullscreenExitOutput: "transcript" });
    assert.equal(picked.getFullscreenExitOutput(), "transcript");
    picked.setFullscreenExitOutput("resume-hint");
    assert.equal(picked.getFullscreenExitOutput(), "resume-hint");
});
