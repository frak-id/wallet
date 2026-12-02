import { useEffect } from "react";
import {
    onboardingTourStore,
    type TourVariants,
} from "@/stores/onboardingTourStore";

/** Tells the page tour which choice is made on screen, so it can explain that choice. */
export function useTourVariant<K extends keyof TourVariants>(
    name: K,
    value: TourVariants[K] | undefined
) {
    const setVariant = onboardingTourStore((s) => s.setVariant);
    useEffect(() => {
        setVariant(name, value);
        return () => setVariant(name, undefined);
    }, [name, value, setVariant]);
}
