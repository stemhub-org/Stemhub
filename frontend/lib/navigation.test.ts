import { describe, expect, it } from "vitest";
import { currentPageName, isActive, shortcutTarget } from "./navigation";

function key(value: string, target: Element = document.body, extra: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent("keydown", { key: value, ...extra });
    Object.defineProperty(event, "target", { value: target });
    return event;
}

describe("navigation", () => {
    it("counts a project page as Projects and only the exact Overview as Overview", () => {
        expect(isActive("/dashboard/projects", "/projects/history")).toBe(true);
        expect(isActive("/dashboard", "/dashboard/settings")).toBe(false);
        expect(currentPageName("/projects/pull-requests")).toBe("Projets");
        expect(currentPageName("/dashboard/profile")).toBe("Profil");
        expect(currentPageName("/admin/users")).toBe("Utilisateurs");
    });

    it("opens the pages with the keys 1 to 4, never while typing", () => {
        expect(shortcutTarget(key("2"), "/dashboard")).toBe("/dashboard/projects");
        expect(shortcutTarget(key("4"), "/dashboard")).toBe("/dashboard/settings");
        expect(shortcutTarget(key("2"), "/admin")).toBe("/admin/users");
        expect(shortcutTarget(key("5"), "/dashboard")).toBeNull();
        expect(shortcutTarget(key("a"), "/dashboard")).toBeNull();
        expect(shortcutTarget(key("1", document.body, { ctrlKey: true }), "/dashboard")).toBeNull();
        expect(shortcutTarget(key("1", document.createElement("input")), "/dashboard")).toBeNull();
    });
});
