"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { DevicePanel } from "@/components/ui/DevicePanel";
import { DeviceScreen } from "@/components/ui/DeviceScreen";
import { StepGrid } from "@/components/ui/StepGrid";
import { buttonClasses } from "@/components/ui/Button";
import { toLevels } from "@/lib/activity";
import { useProjectActivity } from "@/lib/queries";
import type { Project } from "@/types/project";

const DAYS = 16;

export function ContinueCard({ project }: { project: Project }) {
    const { data: activity } = useProjectActivity(project.id);
    const counts = (activity?.daily_activity ?? []).slice(-DAYS).map((day) => day.count);
    const saves = counts.reduce((sum, count) => sum + count, 0);
    const steps = counts.length ? toLevels(counts) : new Array<number>(DAYS).fill(0);

    return (
        <DevicePanel label="Continue where you left off" serial={project.is_public ? "Public" : "Private"}>
            <DeviceScreen status={project.name} meta={activity ? `${saves} saves · ${DAYS} days` : undefined}>
                <StepGrid shape="bar" steps={steps} label={`${saves} versions saved in the last ${DAYS} days`} />
            </DeviceScreen>
            <Link href={`/projects?id=${project.id}`} className={`${buttonClasses("secondary", "sm")} self-start`}>
                Open project
                <ArrowRight size={14} aria-hidden="true" />
            </Link>
        </DevicePanel>
    );
}
