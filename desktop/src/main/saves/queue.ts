// Every save goes through here: copied on this computer first, then sent when
// possible. Online or offline, after a crash or a network cut, the path is the same.
import { setTimeout as sleep } from "node:timers/promises";
import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import type { Version } from "../api/schemas";
import { sha256OfFile } from "../files/disk";
import type { WorkingCopies, WorkingCopy } from "../workingCopies";
import { BranchRefused, SaveError } from "./errors";
import { createOwnBranch, findOwnBranch, newBranchName } from "./newBranch";
import { prepareSave, type Prepared } from "./prepare";
import { sendSave } from "./send";
import type { Save, SaveStore } from "./store";

const RETRY_DELAYS_MS = [5_000, 15_000, 60_000];
/** Sending again never makes a second version, so quitting doesn't wait for a slow server. */
const QUIT_WAIT_MS = 2_000;

/**
 * - waiting: to be sent as soon as possible (`problem` says what stopped the last try)
 * - sending
 * - needs_approval: holds samples from outside the project's folder that the user hasn't seen
 * - other_account: made by another user, who has to sign in
 * - failed: the server refused it; `retry` or `discard`
 */
export type QueuedState = "waiting" | "sending" | "needs_approval" | "other_account" | "failed";

export interface QueuedSave {
    save: Save;
    state: QueuedState;
    problem: string | null;
    /** While sending: how many of the files the server didn't have are uploaded. */
    progress: { done: number; total: number } | null;
}

export interface Sent {
    save: Save;
    version: Version;
}

/** The user signed in, and the API as them: it refuses to go on once someone else signs in. */
export interface SignedIn {
    account: string;
    api: Pick<ApiClient, "checkMissing" | "uploadFile" | "createVersion" | "createBranch" | "listBranches">;
}

export interface QueueOptions {
    store: SaveStore;
    workingCopies: WorkingCopies;
    /** Fails like any request when it can't tell who is signed in. */
    signedIn: () => Promise<SignedIn>;
    /** The id of the user signed in, or null when it isn't known yet, as offline. */
    knownAccount: () => string | null;
    documents: string;
    sharedFolders?: readonly string[];
    /** How long to wait after each failure in a row, in milliseconds. */
    retryDelays?: readonly number[];
    onChange?: () => void;
    /** `save.own_branch` is set when the version went to a new branch: to tell the user. */
    onSent?: (sent: Sent) => void;
}

export interface NewSave {
    projectFile: string;
    message: string | null;
    signal?: AbortSignal;
    onProgress?: (done: number, total: number) => void;
}

interface Item extends QueuedSave {
    failures: number;
    retryAt: number;
    /** Even the branch made for it was refused. */
    isBranchRefused: boolean;
}

const idOf = (save: Save) => save.version.version_id;
const toItem = (save: Save): Item => ({ save, state: save.approved ? "waiting" : "needs_approval", problem: null, progress: null, failures: 0, retryAt: 0, isBranchRefused: false });

export class SaveQueue {
    /** Oldest first. */
    private items: readonly Item[];
    private readonly closing = new AbortController();
    private current: { id: string; cancel: AbortController; ended: Promise<void> } | null = null;
    /** The saves being forgotten: not to be sent meanwhile. */
    private readonly discarding = new Set<string>();
    private lastTurn: Promise<unknown> = Promise.resolve();
    private loop: Promise<void> = Promise.resolve();
    private interrupt: () => void = () => undefined;
    private isNudged = false;

    private constructor(
        private readonly options: QueueOptions,
        saves: readonly Save[],
    ) {
        this.items = saves.map(toItem);
    }

    /** Takes back the saves a crash or a restart left waiting, and starts sending. */
    static async open(options: QueueOptions): Promise<SaveQueue> {
        const { saves } = await options.store.list();
        const queue = new SaveQueue(options, saves);
        await queue.catchUp();
        queue.loop = queue.run();
        return queue;
    }

    list(): readonly QueuedSave[] {
        return this.items.map(({ save, state, problem, progress }) => ({ save, state, problem, progress }));
    }

    /** Copies the project as it is now, to send it as soon as possible. Ends once the copy is safe. */
    save({ projectFile, message, signal, onProgress }: NewSave): Promise<Prepared> {
        // One at a time: the second save of a file builds on the first.
        return this.inTurn(async () => {
            signal?.throwIfAborted();
            const { store, workingCopies, documents, sharedFolders, knownAccount } = this.options;
            const copy = workingCopies.find(projectFile);
            if (!copy) throw new SaveError("not_linked", "Choose the StemHub project this file belongs to before saving it.");
            const user = knownAccount();
            if (user !== null && user !== copy.account) throw new SaveError("other_account", "Another StemHub account saves this file. Sign in with it, or choose a project of yours.");
            await refuseUnchanged(copy);
            const request = {
                projectFile,
                message,
                account: copy.account,
                projectId: copy.project_id,
                branchId: copy.branch_id,
                // A save goes on the branch if nobody saved there since the version this file holds.
                headVersionId: copy.version_id,
                parentVersionId: copy.version_id,
                approvedOutside: copy.approved_outside,
            };
            const prepared = await prepareSave(request, { store, documents, sharedFolders, signal, onProgress });
            this.items = [...this.items, toItem(prepared.save)];
            await workingCopies.set(holding(copy, prepared.save));
            this.nudge();
            return prepared;
        });
    }

    /** The user agrees to upload the save's samples from outside the project's folder, now and in later saves. */
    approve(versionId: string): Promise<void> {
        return this.inTurn(async () => {
            const item = this.find(versionId);
            if (!item) return;
            const { store, workingCopies } = this.options;
            const copy = workingCopies.find(item.save.project_file);
            const sources = new Set([...(copy?.approved_outside ?? []), ...item.save.outside.map(({ source }) => source)]);
            if (copy) await workingCopies.set({ ...copy, approved_outside: [...sources] });
            for (const { save, state } of this.items) {
                const isSameFile = idOf(save) === versionId || save.project_file === item.save.project_file;
                if (state !== "needs_approval" || !isSameFile || !save.outside.every(({ source }) => sources.has(source))) continue;
                await store.update({ ...save, approved: true });
                this.change(idOf(save), { save: { ...save, approved: true }, state: "waiting" });
            }
            this.nudge();
        });
    }

    /** Tries a refused save again: on another new branch, if the first one was refused too. */
    retry(versionId: string): Promise<void> {
        return this.inTurn(async () => {
            const item = this.find(versionId);
            if (item?.state !== "failed") return;
            if (item.isBranchRefused) await this.rewrite({ ...item.save, own_branch: null });
            this.change(versionId, { state: "waiting", failures: 0, retryAt: 0, isBranchRefused: false });
            this.nudge();
        });
    }

    /** Tries everything again now: another user signed in, or the computer woke up. */
    wake(): void {
        this.items = this.items.map((item) => ({ ...item, failures: 0, retryAt: 0, state: item.state === "other_account" ? "waiting" : item.state }));
        this.nudge();
    }

    /** Forgets a save that isn't sent. The user's project isn't touched. */
    async discard(versionId: string): Promise<void> {
        this.discarding.add(versionId);
        try {
            if (this.current?.id === versionId) {
                this.current.cancel.abort();
                // Not in turn: the send may be waiting for its own.
                await this.current.ended;
            }
            await this.inTurn(() => this.forget(versionId));
        } finally {
            this.discarding.delete(versionId);
            this.nudge();
        }
    }

    private async forget(versionId: string): Promise<void> {
        const item = this.find(versionId);
        // It was sent just before.
        if (!item) return;
        const { store, workingCopies } = this.options;
        const { parent_version_id, expected_head_version_id } = item.save.version;
        await workingCopies.update((copy) => (copy.version_id === versionId ? { ...copy, version_id: parent_version_id, sha256: null } : copy));
        for (const { save } of this.items) {
            if (save.version.expected_head_version_id !== versionId) continue;
            await this.rewrite({ ...save, version: { ...save.version, parent_version_id, expected_head_version_id } });
        }
        await store.remove(versionId);
        this.items = this.items.filter(({ save }) => idOf(save) !== versionId);
    }

    /** Stops sending, when the app quits. What is left is sent at the next start. */
    async close(): Promise<void> {
        this.closing.abort();
        this.nudge();
        // The saves being copied are kept whole.
        await this.lastTurn;
        await Promise.race([this.loop, sleep(QUIT_WAIT_MS, undefined, { ref: false })]);
    }

    /** A crash can come between a save and the record of what its file holds. */
    private async catchUp(): Promise<void> {
        const { workingCopies } = this.options;
        for (const { save } of this.items) {
            const copy = workingCopies.find(save.project_file);
            const isNext = copy?.project_id === save.project_id && copy.version_id === save.version.parent_version_id;
            if (copy && isNext) await workingCopies.set(holding(copy, save));
        }
    }

    private async run(): Promise<void> {
        while (!this.closing.signal.aborted) {
            this.isNudged = false;
            const now = Date.now();
            const item = this.nextToSend(now);
            if (item) await this.send(item);
            else await this.pause(now);
        }
    }

    /** The oldest save that can go now: not one that builds on another still waiting. */
    private nextToSend(now: number): Item | undefined {
        const waiting = new Set(this.items.map(({ save }) => idOf(save)));
        return this.items.find(
            ({ save, state, retryAt }) =>
                state === "waiting" && retryAt <= now && !this.discarding.has(idOf(save)) && !waiting.has(save.version.expected_head_version_id ?? ""),
        );
    }

    /** Until something changes, or the next try is due. */
    private async pause(now: number): Promise<void> {
        if (this.isNudged) return;
        const due = this.items.filter(({ state, retryAt }) => state === "waiting" && retryAt > now).map(({ retryAt }) => retryAt);
        const nextTry = Math.min(...due);
        let timer: NodeJS.Timeout | undefined;
        await new Promise<void>((resolve) => {
            this.interrupt = resolve;
            if (Number.isFinite(nextTry)) timer = setTimeout(resolve, Math.max(0, nextTry - Date.now()));
        });
        clearTimeout(timer);
    }

    private async send({ save }: Item): Promise<void> {
        const id = idOf(save);
        const cancel = new AbortController();
        const signal = AbortSignal.any([cancel.signal, this.closing.signal]);
        const ended = this.trySending(save, signal).catch((error: unknown) => {
            this.change(id, signal.aborted ? { state: "waiting", progress: null } : this.afterFailure(id, error));
        });
        this.current = { id, cancel, ended };
        await ended;
        this.current = null;
    }

    private async trySending(save: Save, signal: AbortSignal): Promise<void> {
        const id = idOf(save);
        const { store, signedIn, onSent } = this.options;
        this.change(id, { state: "sending" });
        const { account, api } = await signedIn();
        if (account !== save.account) return this.change(id, { state: "other_account" });
        signal.throwIfAborted();
        try {
            const onProgress = (done: number, total: number) => this.change(id, { progress: { done, total } });
            const version = await sendSave(save, { api, store, signal, onProgress });
            this.items = this.items.filter((item) => idOf(item.save) !== id);
            this.notify();
            onSent?.({ save, version });
        } catch (error) {
            // Once: a second refusal has another reason.
            if (!(error instanceof BranchRefused) || save.own_branch?.id) throw error;
            await this.moveToOwnBranch(save, api);
            this.change(id, { state: "waiting", progress: null, failures: 0 });
        }
    }

    private afterFailure(id: string, error: unknown): Partial<Item> {
        const failures = (this.find(id)?.failures ?? 0) + 1;
        const isKnown = error instanceof ApiError || error instanceof SaveError || error instanceof BranchRefused;
        const problem = isKnown ? error.message : "Something went wrong while sending this save.";
        if (!isKnown) console.error("Couldn't send a save:", error);
        // Signed out: the next sign-in wakes the queue.
        const canRetry = error instanceof ApiError && (error.retryable || error.kind === "signed_out");
        if (!canRetry) return { state: "failed", problem, progress: null, failures, isBranchRefused: error instanceof BranchRefused };
        const { retryDelays = RETRY_DELAYS_MS } = this.options;
        const delay = retryDelays[Math.min(failures, retryDelays.length) - 1] ?? 0;
        return { state: "waiting", problem, progress: null, failures, retryAt: Date.now() + delay };
    }

    /** Moves a save, and those that build on it, to a new branch starting from the version it comes from. */
    private async moveToOwnBranch(refused: Save, api: SignedIn["api"]): Promise<void> {
        const { workingCopies } = this.options;
        const branches = await api.listBranches(refused.project_id);
        const made = findOwnBranch(refused, branches);
        const names = this.items.flatMap(({ save }) => (save.own_branch ? [save.own_branch.name] : []));
        const name = made?.name ?? newBranchName(refused, branches, names);
        const save = { ...refused, own_branch: { name, id: null } };
        if (!made) await this.rewrite(save);
        const branch = made ?? (await createOwnBranch(api, save, name));

        // Not while a save is being made: it could build on this one.
        await this.inTurn(async () => {
            const moved = this.buildingOn(idOf(save)).map((item) => item.save);
            const ids = new Set([save, ...moved].map(idOf));
            // The refused save last: if a crash comes first, it is refused again, and all this done again.
            for (const other of moved) await this.rewrite({ ...other, branch_id: branch.id });
            await workingCopies.update((copy) => (ids.has(copy.version_id ?? "") ? { ...copy, branch_id: branch.id } : copy));
            const start = branch.start_version_id;
            const version = { ...save.version, parent_version_id: start, expected_head_version_id: start };
            await this.rewrite({ ...save, branch_id: branch.id, own_branch: { name, id: branch.id }, version });
        });
    }

    /** The saves waiting that come after this one, directly or not. */
    private buildingOn(versionId: string): readonly Item[] {
        const next = this.items.filter(({ save }) => save.version.expected_head_version_id === versionId);
        return next.flatMap((item) => [item, ...this.buildingOn(idOf(item.save))]);
    }

    private async rewrite(save: Save): Promise<void> {
        await this.options.store.update(save);
        this.change(idOf(save), { save });
    }

    private find(versionId: string): Item | undefined {
        return this.items.find(({ save }) => idOf(save) === versionId);
    }

    private change(versionId: string, change: Partial<Item>): void {
        this.items = this.items.map((item) => (idOf(item.save) === versionId ? { ...item, ...change } : item));
        this.notify();
    }

    private nudge(): void {
        this.isNudged = true;
        this.interrupt();
        this.notify();
    }

    private notify(): void {
        try {
            this.options.onChange?.();
        } catch (error) {
            console.error("Couldn't tell that the saves changed:", error);
        }
    }

    private inTurn<T>(task: () => Promise<T>): Promise<T> {
        const turn = this.lastTurn.then(task);
        this.lastTurn = turn.catch(() => undefined);
        return turn;
    }
}

/** The working copy once saved: the file holds the new version, sent or not. */
const holding = (copy: WorkingCopy, save: Save): WorkingCopy => ({
    ...copy,
    branch_id: save.branch_id,
    version_id: idOf(save),
    sha256: save.version.manifest.project_files[0]?.sha256 ?? null,
});

async function refuseUnchanged({ file, sha256 }: WorkingCopy): Promise<void> {
    if (sha256 === null) return;
    // A file that can't be read is reported by the save itself.
    const current = await sha256OfFile(file).catch(() => null);
    if (current === sha256) throw new SaveError("unchanged", "Nothing changed since the last version. Save the project in your DAW first.");
}
