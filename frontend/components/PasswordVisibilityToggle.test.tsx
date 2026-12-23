import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { PasswordVisibilityToggle } from "./PasswordVisibilityToggle";

function Field() {
    const [visible, setVisible] = useState(false);
    return (
        <div className="relative">
            <input aria-label="Mot de passe" type={visible ? "text" : "Mot de passe"} defaultValue="secret" />
            <PasswordVisibilityToggle visible={visible} onToggle={() => setVisible(!visible)} />
        </div>
    );
}

describe("PasswordVisibilityToggle", () => {
    it("shows then hides the password, and says which it will do", () => {
        render(<Field />);
        const input = screen.getByLabelText("Mot de passe");
        expect(input.getAttribute("type")).toBe("Mot de passe");

        fireEvent.click(screen.getByRole("button", { name: "Afficher le mot de passe" }));
        expect(input.getAttribute("type")).toBe("text");
        expect(screen.getByRole("button", { name: "Masquer le mot de passe" }).getAttribute("aria-pressed")).toBe("true");

        fireEvent.click(screen.getByRole("button", { name: "Masquer le mot de passe" }));
        expect(input.getAttribute("type")).toBe("Mot de passe");
    });

    it("never submits the form it sits in", () => {
        render(<form><PasswordVisibilityToggle visible={false} onToggle={() => undefined} /></form>);
        expect(screen.getByRole("button", { name: "Afficher le mot de passe" }).getAttribute("type")).toBe("button");
    });
});
