import { describe, expect, it } from "vitest";
import { serverMessage } from "./serverMessages";

describe("serverMessage", () => {
    it("says the server's answer in French", () => {
        expect(serverMessage("Username already taken")).toBe("Ce nom d’utilisateur est déjà pris.");
        expect(serverMessage("Value error, Username contains invalid characters")).toBe("Ce nom d’utilisateur contient des caractères non autorisés.");
    });

    it("keeps how long to wait after too many tries", () => {
        expect(serverMessage("Too many data exports. Try again in 40 minutes.")).toBe("Trop d’essais. Réessaie dans 40\u00a0min.");
        expect(serverMessage("Too many failed sign-in attempts. Try again in 1 hour.")).toBe("Trop d’essais. Réessaie dans 1\u00a0h.");
    });

    it("shows an unknown answer as it came", () => {
        expect(serverMessage("Database unavailable")).toBe("Database unavailable");
    });
});
