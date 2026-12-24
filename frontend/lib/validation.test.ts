import { describe, expect, it } from "vitest";
import { newPasswordError, usernameError } from "./validation";

describe("usernameError", () => {
    it.each(["abc", "x".repeat(32), "Hubert Touraine", "  abc  "])("accepts %j", (username) => {
        expect(usernameError(username)).toBeNull();
    });

    it.each(["", "ab", "   ab   ", "x".repeat(33)])("refuses %j", (username) => {
        expect(usernameError(username)).toBe("Le nom d’utilisateur doit faire entre 3 et 32 caractères.");
    });
});

describe("newPasswordError", () => {
    it.each(["eight888", "x".repeat(72), "é".repeat(36)])("accepts %j", (password) => {
        expect(newPasswordError(password)).toBeNull();
    });

    it("refuses passwords shorter than 8 characters", () => {
        expect(newPasswordError("seven77")).toBe("Le mot de passe doit faire au moins 8 caractères.");
    });

    it("counts bytes, not characters, for the upper limit", () => {
        expect(newPasswordError("x".repeat(73))).toBe("Le mot de passe est trop long (72 octets au maximum).");
        expect(newPasswordError("é".repeat(37))).toBe("Le mot de passe est trop long (72 octets au maximum).");
    });
});
