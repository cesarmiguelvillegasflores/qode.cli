import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { BrowserItem } from "../../../shared/browser.ts";
import type { Load } from "../dwell.ts";
import type { Inventory } from "../inventory.ts";

// What each screen offers to get, besides what the user already has.

export type StoreRow = BrowserItem & {
    // What it says on the right.
    markdown: () => string;
    // What brings the rest of it from the internet, if something is missing.
    missing?: () => Load | undefined;
    // What to say once it is added, or undefined if it was left.
    get: (ctx: ExtensionContext) => Promise<string | undefined>;
};

export type Rows = (inventory: Inventory) => StoreRow[];

export interface Shelf {
    // Offered without searching: what is there already is left out.
    featured: Rows;
    // More of it, once it arrives from the internet; undefined if it does not.
    popular?: () => Promise<Rows | undefined>;
    search: {
        title: (again: boolean) => string;
        help: () => string;
        // Asks what to look for; undefined if left or nothing was found.
        run: (ctx: ExtensionContext) => Promise<Rows | undefined>;
    };
}
