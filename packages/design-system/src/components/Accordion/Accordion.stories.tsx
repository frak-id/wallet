import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@frak-labs/design-system/components/Accordion";
import { Text } from "@frak-labs/design-system/components/Text";
import { fixtures, longText } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const titles = ["How do rewards work?", "When do I get paid?", "Is it free?"];

const items = titles.map((title, index) => (
    <AccordionItem key={title} value={`item-${index}`}>
        <AccordionTrigger>{title}</AccordionTrigger>
        <AccordionContent>
            <Text color="secondary">Answer for {title}</Text>
        </AccordionContent>
    </AccordionItem>
));

const meta = preview.meta({
    title: "Layout/Accordion",
    component: Accordion,
    subcomponents: { AccordionItem, AccordionTrigger, AccordionContent },
    parameters: { layout: "padded" },
});

export const SingleCollapsible = meta.story({
    args: { type: "single", collapsible: true, defaultValue: "item-0" },
    render: (args) => <Accordion {...args}>{items}</Accordion>,
});

export const Multiple = meta.story({
    args: { type: "multiple", defaultValue: ["item-0", "item-2"] },
    render: (args) => <Accordion {...args}>{items}</Accordion>,
});

export const DisabledItem = meta.story({
    render: () => (
        <Accordion type="single" collapsible>
            <AccordionItem value="open">
                <AccordionTrigger>Available</AccordionTrigger>
                <AccordionContent>Content</AccordionContent>
            </AccordionItem>
            <AccordionItem value="locked" disabled>
                <AccordionTrigger>Locked</AccordionTrigger>
                <AccordionContent>Content</AccordionContent>
            </AccordionItem>
        </Accordion>
    ),
});

export const LongSentence = meta.story({
    render: () => (
        <Accordion type="single" collapsible defaultValue="item-0">
            <AccordionItem value="item-0">
                <AccordionTrigger>{fixtures.longSentence}</AccordionTrigger>
                <AccordionContent>
                    <Text>{longText(4)}</Text>
                </AccordionContent>
            </AccordionItem>
        </Accordion>
    ),
});

export const SingleCharacterAndNonLatin = meta.story({
    render: () => (
        <Accordion type="multiple" defaultValue={["a", "b"]}>
            <AccordionItem value="a">
                <AccordionTrigger>{fixtures.singleChar}</AccordionTrigger>
                <AccordionContent>
                    <Text>{fixtures.singleChar}</Text>
                </AccordionContent>
            </AccordionItem>
            <AccordionItem value="b">
                <AccordionTrigger>{fixtures.nonLatin}</AccordionTrigger>
                <AccordionContent>
                    <Text>{fixtures.nonLatin}</Text>
                </AccordionContent>
            </AccordionItem>
        </Accordion>
    ),
});

export const LongUnbreakableText = meta.story({
    render: () => (
        <Accordion type="single" collapsible defaultValue="item-0">
            <AccordionItem value="item-0">
                <AccordionTrigger>
                    firstname.lastname.example@averylongsubdomain123.example.org
                </AccordionTrigger>
                <AccordionContent>
                    <Text>
                        firstname.lastname.example@averylongsubdomain123.example.org
                    </Text>
                </AccordionContent>
            </AccordionItem>
        </Accordion>
    ),
});
