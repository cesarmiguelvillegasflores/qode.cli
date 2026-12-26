import type { Api, Model } from "@earendil-works/pi-ai";
import { clampLevel, modelKey } from "../../shared/profiles.ts";
import type { Profile, Role } from "../../shared/profiles.ts";
import type { Level } from "../../shared/model.ts";

// The recommended profiles, made from the models of the account. Price is the only measure of how
// capable a model is that pi gives, so they are a starting point to edit.

export const KINDS = ["quality", "balanced", "saving"] as const;
export type Kind = (typeof KINDS)[number];

type Tier = "best" | "strong" | "mid" | "cheap";

const PLANS: Record<Kind, Record<Role, [Tier, Level]>> = {
    quality: {
        main: ["best", "high"],
        explorer: ["mid", "medium"],
        writer: ["strong", "high"],
        verifier: ["strong", "high"],
        review: ["strong", "high"],
        guard: ["mid", "off"],
    },
    balanced: {
        main: ["strong", "medium"],
        explorer: ["cheap", "low"],
        writer: ["mid", "medium"],
        verifier: ["mid", "medium"],
        review: ["mid", "medium"],
        guard: ["cheap", "off"],
    },
    saving: {
        main: ["mid", "low"],
        explorer: ["cheap", "low"],
        writer: ["mid", "low"],
        verifier: ["cheap", "low"],
        review: ["cheap", "low"],
        guard: ["cheap", "off"],
    },
};

/** A profile from `candidates()`, or undefined if there are not two to choose between. */
export function recommend(kind: Kind, sorted: readonly Model<Api>[]): Profile | undefined {
    const count = sorted.length;
    if (count < 2) {
        return undefined;
    }
    const at: Record<Tier, number> = {
        cheap: 0,
        mid: 1,
        strong: Math.max(1, count - 2),
        best: count - 1,
    };
    return Object.fromEntries(
        Object.entries(PLANS[kind]).map(([role, [tier, level]]) => {
            const model = sorted[at[tier]]!;
            return [role, { model: modelKey(model), thinking: clampLevel(model, level) }];
        }),
    );
}
