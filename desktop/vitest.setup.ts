import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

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
