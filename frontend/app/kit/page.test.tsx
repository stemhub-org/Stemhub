import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import KitPage from "./page";

vi.mock("next/navigation", () => ({
    notFound: () => {
        throw new Error("NEXT_NOT_FOUND");
    },
    usePathname: () => "/kit",
    useRouter: () => ({ push: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "dark", setTheme: vi.fn() }) }));

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

// the bar and the account menu ask the API who is signed in
function renderKit() {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 401 })));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const Wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    return render(<KitPage />, { wrapper: Wrapper });
}

describe("KitPage", () => {
    it("shows the components outside production", () => {
        vi.stubEnv("NODE_ENV", "development");
        renderKit();
        expect(screen.getByRole("heading", { name: "Kit" })).toBeTruthy();
        expect(screen.getByRole("heading", { name: "Button" })).toBeTruthy();
    });

    it("answers 404 in production", () => {
        vi.stubEnv("NODE_ENV", "production");
        expect(() => renderKit()).toThrow("NEXT_NOT_FOUND");
    });

    // a new component in components/ui fails here until it's added to the kit
    it("shows every component of components/ui", () => {
        const ui = join(process.cwd(), "components/ui");
        const showcase = readFileSync(join(process.cwd(), "app/kit/KitShowcase.tsx"), "utf8");
        const components = readdirSync(ui)
            .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
            .map((file) => file.replace(".tsx", ""));

        expect(components.filter((name) => !showcase.includes(`@/components/ui/${name}"`))).toEqual([]);
    });
});
