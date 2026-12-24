import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { UserProfile } from "@/types/user";
import { DesktopAppCard } from "./components/DesktopAppCard";
import { IntegrationsTab } from "./settings/components/InfoTabs";

// these pages as the StemHub desktop app builds them
vi.mock("@/lib/platform", () => ({ IS_DESKTOP: true }));

it("never offers the desktop app inside itself", () => {
    render(
        <>
            <DesktopAppCard />
            <IntegrationsTab user={{ email: "jb@example.com" } as UserProfile} />
        </>,
    );

    expect(screen.getByText("Google")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /l’app/ })).toBeNull();
    expect(screen.queryByText(/l’app StemHub/i)).toBeNull();
});
