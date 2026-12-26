import assert from "node:assert/strict";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { Scene, freeSide, locateStage } from "../../../src/shared/null/scene.ts";
import { locate } from "../../../src/shared/null/motion.ts";
import type { Stage } from "../../../src/shared/null/scene.ts";

const FOOTER = { help: "enter next", counter: "1/2" };

function fakeTui(rows = 30, columnCount = 100) {
    // In order of opening: the last one is drawn in front.
    const overlays: { open: () => boolean; render: () => string[]; options: any }[] = [];
    const tui = {
        terminal: { rows: rows, columns: columnCount },
        requestRender() {},
        showOverlay(component: any, options: any) {
            let removed = false;
            overlays.push({ open: () => !removed, render: () => component.render(), options });
            return { hide: () => (removed = true), setHidden() {} };
        },
    } as unknown as TUI;
    const openOnes = () => overlays.filter((o) => o.open());
    return { tui, overlays, openOnes };
}

const topic = { fg: (_c: string, t: string) => t } as unknown as Theme;

function create(stage: Stage, options: { home?: boolean } = {}) {
    const { tui, overlays, openOnes } = fakeTui();
    const notices: string[] = [];
    let closed = 0;
    let current = stage;
    const scene = new Scene({
        tui,
        topic: () => topic,
        stage: () => current,
        ...(options.home && { home: () => ({ id: "null", row: 20, col: 1, width: 7, height: 4 }) }),
        announce: (place) => void notices.push(place),
        onClose: () => void closed++,
    });
    scene.update(Date.now() + 1000);
    return {
        scene,
        overlays,
        openOnes,
        notices,
        closed: () => closed,
        change: (added: Stage) => (current = added),
        text: () => openOnes().flatMap((o) => o.render()).join("\n"),
    };
}

test("frames the zone, talks in the balloon and on closing removes everything", () => {
    const t = create({ text: "This is the model.", footer: FOOTER, zone: { id: "model", row: 0, col: 40, width: 10, height: 1 } });
    assert.match(t.text(), /This is the model\./);
    // null, the balloon and the frame's pieces.
    assert.ok(t.openOnes().length > 2);
    t.scene.close();
    assert.equal(t.openOnes().length, 0);
    assert.equal(t.closed(), 1);
    t.scene.close();
    assert.equal(t.closed(), 1);
});

test("to the front opens its overlays again after the others", () => {
    const t = create({ text: "Hi.", footer: FOOTER, zone: { id: "x", row: 5, col: 5, width: 4, height: 1 } });
    const before = t.openOnes().length;
    const menu = t.overlays.length;
    t.scene.inFront();
    assert.equal(t.openOnes().length, before);
    // All the open ones are later than what was there.
    assert.ok(t.openOnes().every((o) => t.overlays.indexOf(o) >= menu));
    assert.match(t.text(), /Hi\./);
});

test("comes out of its place, returns to it and announces where it is", () => {
    const t = create({ text: "Hi.", footer: FOOTER }, { home: true });
    assert.deepEqual(t.notices, ["leaving"]);
    t.scene.update(Date.now() + 5000);
    assert.deepEqual(t.notices, ["leaving", "outside"]);
    t.scene.goBack();
    t.scene.update(Date.now() + 10_000);
    assert.deepEqual(t.notices, ["leaving", "outside", "returning", "at-home"]);
    assert.equal(t.closed(), 1);
});

test("talks from its home without leaving, leaves to point and returns to talk", () => {
    const home = { id: "null", row: 20, col: 1, width: 7, height: 4 };
    const atHome = { text: "Hi.", footer: FOOTER, atHome: home };
    const t = create(atHome, { home: true });
    const balloon = () => t.openOnes().find((o) => o.render().some((l) => l.includes("enter next")))!;
    assert.deepEqual(t.notices, []);
    // Stuck above null, with the tail over it.
    assert.equal(balloon().options.row + balloon().render().length, 20);
    assert.equal(balloon().options.col + balloon().render().at(-1)!.indexOf("▼"), 4);
    // The chat grows: the balloon rises and null does not travel.
    t.change({ ...atHome, atHome: { ...home, row: 17, height: 7 } });
    t.scene.update(Date.now() + 1100);
    assert.equal(balloon().options.row + balloon().render().length, 17);
    assert.deepEqual(t.notices, []);

    t.change({ text: "Look.", footer: FOOTER, zone: { id: "x", row: 0, col: 40, width: 5, height: 1 } });
    t.scene.update(Date.now() + 2000);
    assert.deepEqual(t.notices, ["leaving"]);
    t.scene.update(Date.now() + 4000);
    assert.match(balloon().render().join(""), /◀/);
    t.change(atHome);
    t.scene.update(Date.now() + 5000);
    t.scene.update(Date.now() + 7000);
    assert.deepEqual(t.notices, ["leaving", "outside", "returning", "at-home"]);
    // It is already in its place: it finishes at once, without another trip.
    t.scene.goBack();
    assert.equal(t.closed(), 1);
    assert.equal(t.notices.length, 4);
});

test("on leaving grows and on returning shrinks, through all the sizes", (t) => {
    t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 1_000_000 });
    const { tui, overlays } = fakeTui();
    const scene = new Scene({
        tui,
        topic: () => topic,
        stage: () => ({ text: "Hi.", footer: FOOTER }),
        home: () => ({ id: "null", row: 20, col: 1, width: 7, height: 4 }),
    });
    const widths: number[] = [];
    const follow = () => {
        widths.length = 0;
        for (let i = 0; i < 100 && scene.opened; i++) {
            widths.push(overlays[0]!.options.width);
            t.mock.timers.tick(16);
        }
    };
    scene.update();
    follow();
    assert.equal(widths[0], 7);
    // Whole, with the column that separates it from the balloon.
    assert.equal(widths.at(-1), 15);
    assert.ok(new Set(widths).size >= 8);
    scene.goBack();
    follow();
    assert.equal(widths[0], 15);
    assert.equal(widths.at(-1), 7);
    assert.ok(new Set(widths).size >= 8);
    assert.ok(!scene.opened);
});

test("without a zone goes top right, bottom or in the center", () => {
    const block = { width: 40, height: 8 };
    const screen = { rows: 30, columnCount: 100 };
    const base = { text: "", footer: FOOTER };
    assert.deepEqual(locateStage({ ...base, place: "up" }, block, screen), { row: 1, col: 59 });
    assert.deepEqual(locateStage({ ...base, place: "down" }, block, screen), { row: 22, col: 30 });
    assert.deepEqual(locateStage(base, block, screen), { row: 11, col: 30 });
    // Never off a small screen.
    assert.deepEqual(locateStage({ ...base, place: "up" }, block, { rows: 5, columnCount: 30 }), { row: 0, col: 0 });
});

test("beside another zone: stands next to it and keeps framing its own", () => {
    const block = { width: 40, height: 8 };
    const screen = { rows: 40, columnCount: 100 };
    const menu = { id: "menu", row: 10, col: 17, width: 66, height: 20 };
    const row = { id: "command:skill:x", row: 15, col: 18, width: 64, height: 1 };
    // Below the menu, not the row.
    assert.equal(locateStage({ text: "", footer: FOOTER, zone: row, next: menu }, block, screen).row, 31);
});

test("next to a panel: on its left if it fits, otherwise on its right, and otherwise below", () => {
    const block = { width: 44, height: 9 };
    const screen = { rows: 40, columnCount: 110 };
    const base = { text: "", footer: FOOTER };
    const shifted = { id: "menu", row: 7, col: 44, width: 66, height: 27 };
    assert.deepEqual(locateStage({ ...base, beside: shifted }, block, screen), { row: 7, col: 0 });
    assert.deepEqual(freeSide(shifted, screen), { side: "left", columnCount: 43 });
    const onTheLeft = { ...shifted, col: 0 };
    assert.deepEqual(freeSide(onTheLeft, screen), { side: "right", columnCount: 43 });
    assert.deepEqual(freeSide(onTheLeft, { rows: 40, columnCount: 140 }), { side: "right", columnCount: 73 });
    assert.deepEqual(locateStage({ ...base, beside: onTheLeft }, block, { rows: 40, columnCount: 140 }), {
        row: 7,
        col: 67,
    });
    // Centered in 110 columns it fits on neither side: it goes below or above.
    const centered = { ...shifted, col: 22 };
    assert.equal(freeSide(centered, screen), undefined);
    assert.deepEqual(
        locateStage({ ...base, beside: centered }, block, screen),
        locate(centered, false, block, screen),
    );
});

test("next to a panel the balloon narrows to fit", () => {
    const { tui, openOnes } = fakeTui(40, 110);
    const scene = new Scene({
        tui,
        topic: () => topic,
        stage: () => ({
            text: "These are your skills. Move to one and press Tab: it's written in the chat for you.",
            footer: { help: "your turn · → skip · esc exit", counter: "3/6", width: 50 },
            beside: { id: "menu", row: 7, col: 44, width: 66, height: 27 },
        }),
    });
    scene.update(Date.now() + 1000);
    const balloon = openOnes().find((o) => o.render().some((l) => l.includes("skills")))!;
    // null (14) and the balloon fit in the 43 free columns.
    assert.ok(balloon.options.col + balloon.options.width <= 43);
    scene.close();
});

test("a click on a balloon button does its action; outside the buttons, nothing", () => {
    const pressed: string[] = [];
    const components: any[] = [];
    const { tui } = fakeTui(40, 110);
    const show = tui.showOverlay.bind(tui);
    (tui as any).showOverlay = (component: any, options: any) => {
        components.push(component);
        return show(component, options);
    };
    const scene = new Scene({
        tui,
        topic: () => topic,
        stage: () => ({ text: "Hi.", footer: { help: "enter next · esc exit", counter: "1/2", actions: ["skip", "exit"] } }),
        onPress: (action) => void pressed.push(action),
    });
    scene.update(Date.now() + 1000);
    const balloon = components.find((c) => c.render().some((l: string) => l.includes("Hi.")));
    const lines: string[] = balloon.render();
    const row = lines.findIndex((l) => l.includes("esc exit"));
    const col = lines[row]!.indexOf("esc exit");
    const mouse = (type: string, x: number, y: number) => balloon.handleMouse({ type, button: "left", x, y });
    assert.deepEqual(mouse("press", col + 2, row), { handled: true });
    mouse("click", col + 2, row);
    mouse("click", lines[row]!.indexOf("enter next"), row);
    assert.deepEqual(pressed, ["exit", "skip"]);
    // The text is not a button.
    assert.equal(mouse("click", lines[1]!.indexOf("Hi."), 1), undefined);
    scene.close();
});
