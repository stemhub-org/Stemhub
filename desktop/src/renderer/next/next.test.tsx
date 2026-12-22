import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { describe, expect, it, vi } from "vitest";
import Link from "./link";
import { usePathname, useRouter, useSearchParams } from "./navigation";

function Where() {
    const location = useLocation();
    return <p data-testid="where">{location.pathname + location.search}</p>;
}

function renderAt(path: string, page: React.ReactNode) {
    return render(
        <MemoryRouter initialEntries={["/dashboard", path]} initialIndex={1}>
            <Routes>
                <Route path="*" element={<>{page}<Where /></>} />
            </Routes>
        </MemoryRouter>,
    );
}

const where = () => screen.getByTestId("where").textContent;

describe("next/navigation adapter", () => {
    it("gives the path and the query like Next.js", () => {
        function Page() {
            return (
                <p>
                    {usePathname()} {useSearchParams().get("id")}
                </p>
            );
        }
        renderAt("/projects?id=p1", <Page />);

        expect(screen.getByText("/projects p1")).toBeTruthy();
    });

    it("pushes, replaces and goes back", () => {
        function Page() {
            const router = useRouter();
            return (
                <>
                    <button onClick={() => router.push("/projects/history?id=p1")}>push</button>
                    <button onClick={() => router.replace("/projects?id=p1&tab=settings", { scroll: false })}>replace</button>
                    <button onClick={() => router.back()}>back</button>
                    <button onClick={() => router.refresh()}>refresh</button>
                </>
            );
        }
        const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
        renderAt("/projects?id=p1", <Page />);

        fireEvent.click(screen.getByText("push"));
        expect(where()).toBe("/projects/history?id=p1");
        expect(scrollTo).toHaveBeenCalledWith(0, 0);

        fireEvent.click(screen.getByText("replace"));
        expect(where()).toBe("/projects?id=p1&tab=settings");

        // the replaced entry took the pushed one's place
        fireEvent.click(screen.getByText("back"));
        expect(where()).toBe("/projects?id=p1");

        fireEvent.click(screen.getByText("refresh"));
        expect(where()).toBe("/projects?id=p1");
    });
});

describe("next/link adapter", () => {
    it("navigates inside the app", () => {
        renderAt("/dashboard", <Link href="/dashboard/explore" prefetch={false} className="nav">Explore</Link>);

        const link = screen.getByRole("link", { name: "Explore" });
        expect(link.className).toBe("nav");
        expect(link.hasAttribute("prefetch")).toBe(false);
        fireEvent.click(link);
        expect(where()).toBe("/dashboard/explore");
    });

    it("leaves external links and new windows to the main process", () => {
        renderAt(
            "/register",
            <>
                <Link href="/terms" target="_blank">Terms</Link>
                <Link href="https://stemhub.fr">Site</Link>
            </>,
        );

        const terms = screen.getByRole("link", { name: "Terms" });
        expect(terms.getAttribute("href")).toBe("/terms");
        expect(terms.getAttribute("rel")).toBe("noreferrer");
        expect(screen.getByRole("link", { name: "Site" }).getAttribute("href")).toBe("https://stemhub.fr");
    });
});
