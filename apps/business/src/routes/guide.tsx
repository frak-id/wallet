import { createFileRoute } from "@tanstack/react-router";
import { TutorialPage } from "@/module/tutorial/component/TutorialPage";

export const Route = createFileRoute("/guide")({
    component: TutorialPage,
});
