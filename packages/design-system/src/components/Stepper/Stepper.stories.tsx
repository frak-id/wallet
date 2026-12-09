import {
    Stepper,
    type StepperProps,
} from "@frak-labs/design-system/components/Stepper";
import { fixtures, longText } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const steps: StepperProps["steps"] = [
    { title: "Account", description: "Create your wallet" },
    { title: "Connect", description: "Link your store" },
    { title: "Rewards" },
    { title: "Launch", description: "Go live" },
];

const stepLabel: StepperProps["stepLabel"] = ({ number, title, status }) =>
    `Step ${number}: ${title}, ${status}`;

const meta = preview.meta({
    title: "Controls/Stepper",
    component: Stepper,
    args: { steps, stepLabel, activeStep: 0 },
    parameters: { layout: "padded" },
});

export const FirstStepActive = meta.story({ args: { onStepClick: () => {} } });

export const MiddleStepActive = meta.story({
    args: { activeStep: 2, onStepClick: () => {} },
});

export const AllCompleted = meta.story({
    args: { activeStep: steps.length, onStepClick: () => {} },
});

export const ReadOnly = meta.story({ args: { activeStep: 1 } });

export const LongUnbreakableText = meta.story({
    args: {
        activeStep: 1,
        onStepClick: () => {},
        steps: [
            {
                title: fixtures.unbreakableEmail,
                description: fixtures.unbreakableEmail,
            },
            { title: fixtures.hugeNumber, description: fixtures.hugeNumber },
        ],
    },
});

export const LongSentence = meta.story({
    args: {
        activeStep: 1,
        onStepClick: () => {},
        steps: [
            { title: fixtures.longSentence, description: longText(3) },
            { title: `${fixtures.longSentence} Again` },
        ],
    },
});

export const SingleCharacterAndNonLatin = meta.story({
    args: {
        activeStep: 1,
        onStepClick: () => {},
        steps: [
            { title: fixtures.singleChar },
            { title: fixtures.nonLatin, description: fixtures.nonLatin },
        ],
    },
});
