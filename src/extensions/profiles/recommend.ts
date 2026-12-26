import type { Api, Model } from "@earendil-works/pi-ai";
import { KINDS, ROLES, candidates, clampLevel, modelKey } from "../../shared/profiles.ts";
import type { Kind, Profile, Role } from "../../shared/profiles.ts";
import type { Level } from "../../shared/model.ts";

// The recommended profiles, made from the models of the account. Price is the only measure of how
// capable a model is that pi gives, so they are a starting point to edit.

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

/**
 * Which recommended profile this one still is, "custom" if the user's own, or "none". It is made
 * again from the provider of its main model, so changing the model in use does not rename it.
 */
export function nameOf(profile: Profile, models: readonly Model<Api>[]): Kind | "custom" | "none" {
    if (Object.keys(profile).length === 0) {
        return "none";
    }
    const main = profile.main?.model;
    const slash = main?.indexOf("/") ?? -1;
    if (!main || slash < 0) {
        return "custom";
    }
    const sorted = candidates(models, { provider: main.slice(0, slash), id: main.slice(slash + 1) });
    const same = (a: Profile, b: Profile) =>
        ROLES.every(
            (role) =>
                a[role]?.model === b[role]?.model &&
                a[role]?.thinking === b[role]?.thinking &&
                a[role]?.fallback === b[role]?.fallback,
        );
    return KINDS.find((kind) => same(recommend(kind, sorted) ?? {}, profile)) ?? "custom";
}
