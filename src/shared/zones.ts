// A zone is a rectangle of the screen where an extension drew something with a name. Extensions
// do not import each other: they publish them through pi's event bus (`pi.events`) so the
// welcome can point at them.

export interface Zone {
    id: string;
    // Terminal row and column, from 0.
    row: number;
    col: number;
    width: number;
    height: number;
    // "outside" surrounds the zone with the frame; "inside" draws it on its outline, for what
    // already has its own borders (the editor); "arrows" only puts ▶ and ◀ at its sides, for a
    // row of a list, without covering those around.
    border?: "outside" | "inside" | "arrows";
}

export const ZONES_EVENT = "qode:zones";

// Each notice replaces all the previous zones from the same origin.
export interface ZonesNotice {
    origin: "bar" | "start" | "menu" | "chat" | "sidebar";
    zones: Zone[];
}

// A key so as not to repeat on each frame a notice identical to the previous one.
export function zonesKey(zones: Zone[]) {
    return JSON.stringify(zones);
}

// Where null is. While it floats around the screen (the welcome, a lesson) it cannot also be
// seen drawn in its place: whoever moves it announces it and whoever draws it removes it.
export const NULL_EVENT = "qode:null";

export type NullPlace = "leaving" | "outside" | "returning" | "at-home";

export interface NullNotice {
    place: NullPlace;
}

// The chat (`chat` extension): hidden on the "cover", already visible while null travels from
// the start card to its side ("opening") and "open".
export const CHAT_EVENT = "qode:chat";

export type ChatStatus = "cover" | "opening" | "open";

export interface ChatNotice {
    status: ChatStatus;
    // The user has just come in from the cover with Enter.
    withEnter?: boolean;
}
