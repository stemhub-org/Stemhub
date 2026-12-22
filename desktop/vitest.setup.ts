import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

beforeEach(() => {
    // the main process's tests run in Node, without a window
    if (typeof window === "undefined") return;
    let token: string | null = null;
    window.stemhub = {
        session: {
            token: () => token,
            save: vi.fn((next: string) => { token = next; }),
            clear: vi.fn(() => { token = null; }),
        },
    };
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    // the main process's tests run in Node, without browser storage
    if (typeof localStorage !== "undefined") {
        localStorage.clear();
        sessionStorage.clear();
    }
});
