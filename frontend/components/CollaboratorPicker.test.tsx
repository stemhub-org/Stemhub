import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CollaboratorInvite } from "@/lib/queries";
import { CollaboratorPicker } from "./CollaboratorPicker";

function Picker({ start = [] }: { start?: CollaboratorInvite[] }) {
    const [invites, setInvites] = useState(start);
    return <CollaboratorPicker invites={invites} onChange={setInvites} ownUsername="dryssko" />;
}

const typeName = (name: string) =>
    fireEvent.change(screen.getByPlaceholderText("Son nom d’utilisateur StemHub"), { target: { value: name } });

describe("CollaboratorPicker", () => {
    it("adds a producer with Enter, as a Viewer by default, then removes them", () => {
        render(<Picker />);

        typeName("  mika.wav ");
        fireEvent.keyDown(screen.getByPlaceholderText("Son nom d’utilisateur StemHub"), { key: "Enter" });

        const row = screen.getByRole("listitem");
        expect(within(row).getByText("mika.wav")).toBeTruthy();
        expect(within(row).getByText("Lecture")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Retirer mika.wav" }));
        expect(screen.queryByText("mika.wav")).toBeNull();
    });

    it("refuses the owner and a name already on the list", () => {
        render(<Picker start={[{ username: "mika.wav", role: "Editor" }]} />);

        typeName("Dryssko");
        fireEvent.click(screen.getByRole("button", { name: "Ajouter" }));
        expect(screen.getByRole("alert").textContent).toBe("C’est toi\u00a0: le projet est déjà à toi.");

        typeName("MIKA.wav");
        fireEvent.click(screen.getByRole("button", { name: "Ajouter" }));
        expect(screen.getByRole("alert").textContent).toBe("MIKA.wav est déjà dans la liste.");
        expect(screen.getAllByRole("listitem")).toHaveLength(1);
    });
});
