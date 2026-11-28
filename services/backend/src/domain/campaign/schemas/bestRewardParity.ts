// Types only: `BestRewardSchema` and the SDK's `BestReward` must share their keys,
// since Elysia strips any key the schema does not declare. `parts` is web-only.
import type { BestReward } from "@frak-labs/core-sdk/rewards";
import type { BestRewardWire } from "./index";

type SdkBest = Omit<BestReward, "parts">;
type WireBest = BestRewardWire;

type Expect<T extends true> = T;

type OnlyInWire = Exclude<keyof WireBest, keyof SdkBest>;
type OnlyInSdk = Exclude<keyof SdkBest, keyof WireBest>;

type _AssertNoKeysOnlyOnOneSide = Expect<
    [OnlyInWire, OnlyInSdk] extends [never, never] ? true : false
>;

type SharedKey = keyof WireBest & keyof SdkBest;
type MutuallyAssignable<K extends SharedKey> = WireBest[K] extends SdkBest[K]
    ? SdkBest[K] extends WireBest[K]
        ? true
        : false
    : false;

type MismatchedField = {
    [K in SharedKey]: MutuallyAssignable<K> extends true ? never : K;
}[SharedKey];

type _AssertFieldsMutuallyAssignable = Expect<
    MismatchedField extends never ? true : false
>;
