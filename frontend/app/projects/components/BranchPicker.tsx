"use client";

import { useState, useRef, useEffect } from "react";
import { GitBranch, ChevronDown, Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { branchDisplayName, MAIN_BRANCH, variationCountLabel } from "@/lib/branchName";
import type { Branch } from "@/types/project";

interface BranchPickerProps {
    branches: Branch[];
    selectedBranchId: string;
    onBranchChange: (branchId: string) => void;
    isOwner?: boolean;
    onDelete?: (branchId: string) => void;
    onCreate?: (branchName: string) => Promise<void>;
}

export function BranchPicker({
    branches,
    selectedBranchId,
    onBranchChange,
    isOwner,
    onDelete,
    onCreate,
}: BranchPickerProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [isCreating, setIsCreating] = useState(false);
    const [newBranchName, setNewBranchName] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [deleting, setDeleting] = useState<Branch | null>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
                setIsCreating(false);
                setNewBranchName("");
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const selectedBranchName = branchDisplayName(branches.find((branch) => branch.id === selectedBranchId)?.name || MAIN_BRANCH);

    return (
        <div className="flex flex-wrap items-center gap-4">
            <div className="relative" ref={dropdownRef}>
                <button
                    type="button"
                    onClick={() => setIsOpen((prev) => !prev)}
                    className="flex h-10 items-center gap-2 border border-line px-3 caps-label text-foreground transition-colors duration-150 hover:border-border-hover focus-visible:outline-2 focus-visible:outline-foreground"
                    aria-expanded={isOpen}
                    aria-haspopup="listbox"
                    aria-label="Pick a variation"
                >
                    <GitBranch size={14} aria-hidden="true" />
                    <span>{selectedBranchName}</span>
                    <ChevronDown
                        className={`size-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`}
                        aria-hidden
                    />
                </button>
                {isOpen && (
                    <ul
                        role="listbox"
                        className="absolute left-0 top-full z-10 mt-1 min-w-[14rem] border-[1.5px] border-foreground bg-background py-1 shadow-[5px_5px_0_var(--panel-shadow)]"
                    >
                        {branches.map((branch) => (
                            <li
                                key={branch.id}
                                role="option"
                                aria-selected={selectedBranchId === branch.id}
                                className="flex items-center justify-between hover:bg-background-secondary"
                            >
                                <button
                                    type="button"
                                    onClick={() => {
                                        onBranchChange(branch.id);
                                        setIsOpen(false);
                                    }}
                                    className={`flex h-10 w-full items-center gap-2 px-3 text-left text-sm ${selectedBranchId === branch.id ? "font-semibold text-foreground" : "text-foreground-muted hover:text-foreground"}`}
                                >
                                    <GitBranch size={14} className="shrink-0" aria-hidden="true" />
                                    {branchDisplayName(branch.name)}
                                </button>
                                {isOwner && branch.name !== MAIN_BRANCH && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setIsOpen(false);
                                            setDeleting(branch);
                                        }}
                                        className="flex size-10 items-center justify-center text-foreground-muted transition-colors hover:text-signal-text"
                                        title="Delete variation"
                                        aria-label={`Delete variation ${branch.name}`}
                                    >
                                        <Trash2 size={14} aria-hidden="true" />
                                    </button>
                                )}
                            </li>
                        ))}
                        {onCreate && (
                            <li className="mt-1 border-t border-line p-2">
                                {isCreating ? (
                                    <form 
                                        onSubmit={async (e) => {
                                            e.preventDefault();
                                            if (!newBranchName.trim()) return;
                                            setIsSubmitting(true);
                                            try {
                                                await onCreate(newBranchName.trim());
                                                setIsOpen(false);
                                                setIsCreating(false);
                                                setNewBranchName("");
                                            } catch (err) {
                                                console.error(err);
                                            } finally {
                                                setIsSubmitting(false);
                                            }
                                        }} 
                                        className="flex flex-col gap-2"
                                    >
                                        <input 
                                            type="text"
                                            value={newBranchName}
                                            onChange={e => setNewBranchName(e.target.value)}
                                            placeholder="louder-drop"
                                            className="h-10 w-full border-[1.5px] border-foreground/30 bg-background px-3 text-sm hover:border-foreground/60 focus:border-foreground focus:outline-none"
                                            disabled={isSubmitting}
                                            autoFocus
                                        />
                                        <div className="flex items-center justify-end gap-2">
                                            <button 
                                                type="button" 
                                                onClick={() => {
                                                    setIsCreating(false);
                                                    setNewBranchName("");
                                                }} 
                                                className="h-9 px-3 caps-label text-foreground-muted hover:text-foreground disabled:opacity-40"
                                                disabled={isSubmitting}
                                            >
                                                Cancel
                                            </button>
                                            <button 
                                                type="submit" 
                                                disabled={!newBranchName.trim() || isSubmitting} 
                                                className="h-9 border-[1.5px] border-ink bg-primary px-3 caps-label text-primary-foreground disabled:opacity-40"
                                            >
                                                {isSubmitting ? "Creating…" : "Create"}
                                            </button>
                                        </div>
                                    </form>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setIsCreating(true)}
                                        className="flex h-10 w-full items-center gap-2 px-2 text-left caps-label text-foreground transition-colors hover:bg-background-secondary"
                                    >
                                        <Plus size={14} className="shrink-0" aria-hidden="true" />
                                        New variation
                                    </button>
                                )}
                            </li>
                        )}
                    </ul>
                )}
            </div>
            <div className="flex items-center gap-2 caps-label text-foreground-muted">
                <span>
                    {variationCountLabel(branches.map((branch) => branch.name))}
                </span>
            </div>

            <Dialog
                open={deleting !== null}
                onClose={() => setDeleting(null)}
                title="Delete variation"
                footer={
                    <>
                        <Button variant="ghost" onClick={() => setDeleting(null)}>
                            Cancel
                        </Button>
                        <Button
                            variant="danger"
                            className="border border-signal"
                            onClick={() => {
                                if (deleting) onDelete?.(deleting.id);
                                setDeleting(null);
                            }}
                        >
                            Delete
                        </Button>
                    </>
                }
            >
                <p className="text-sm text-foreground-muted">
                    <span className="font-bold text-foreground">{deleting?.name}</span> and its versions go away. The files on your computer stay.
                </p>
            </Dialog>
        </div>
    );
}
