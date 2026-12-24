import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Branch } from "@/types/project";
import { BranchPicker } from "./BranchPicker";

const branch = (id: string, name: string): Branch => ({ id, name, project_id: "p1", created_at: "2026-11-08T10:00:00Z", is_deleted: false, deleted_at: null });
const branches = [branch("b-main", "main"), branch("b-drop", "louder-drop")];

function openPicker(onDelete = vi.fn()) {
    render(<BranchPicker branches={branches} selectedBranchId="b-main" onBranchChange={vi.fn()} isOwner onDelete={onDelete} />);
    fireEvent.click(screen.getByRole("button", { name: "Choisir une variante" }));
    fireEvent.click(screen.getByRole("button", { name: "Supprimer la variante louder-drop" }));
    return onDelete;
}

describe("BranchPicker", () => {
    it("asks in a dialog before deleting a branch", () => {
        const onDelete = openPicker();

        expect(screen.getByRole("dialog")).toBeTruthy();
        expect(onDelete).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: "Supprimer" }));
        expect(onDelete).toHaveBeenCalledWith("b-drop");
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("keeps the branch when the dialog is cancelled", () => {
        const onDelete = openPicker();

        fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
        expect(onDelete).not.toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).toBeNull();
    });
});
