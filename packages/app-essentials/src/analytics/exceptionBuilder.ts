import {
    createDefaultStackParser,
    DOMExceptionCoercer,
    ErrorCoercer,
    ErrorEventCoercer,
    ErrorPropertiesBuilder,
    EventCoercer,
    ObjectCoercer,
    PrimitiveCoercer,
    PromiseRejectionEventCoercer,
    StringCoercer,
} from "@posthog/core/error-tracking";

/** Coercer order matters: the first one matching the thrown value wins. */
export function createExceptionBuilder(): ErrorPropertiesBuilder {
    return new ErrorPropertiesBuilder(
        [
            new DOMExceptionCoercer(),
            new PromiseRejectionEventCoercer(),
            new ErrorEventCoercer(),
            new ErrorCoercer(),
            new EventCoercer(),
            new ObjectCoercer(),
            new StringCoercer(),
            new PrimitiveCoercer(),
        ],
        createDefaultStackParser()
    );
}
