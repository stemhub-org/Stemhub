"use client";

import { Suspense, useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Menu, Plus, X } from "lucide-react";
import { BrandFigure, Wordmark } from "@/app/components/BrandMark";
import { AccountMenu, AccountStrip } from "@/components/AccountMenu";
import NewProjectModal from "@/components/NewProjectModal";
import { KeyIcon } from "@/components/StudioIcons";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Corners } from "@/components/ui/Corners";
import { RollingLabel } from "@/components/ui/RollingLabel";
import { currentPageName, isActive, pagesFor, type NavItem } from "@/lib/navigation";
import { useCurrentUser, useProjectSummary } from "@/lib/queries";
import { useSlidingMark } from "@/lib/useSlidingMark";
import { cn } from "@/lib/utils";

type Panel = "account" | "menu" | null;

// the bar clips its folding parts, so the focus marks sit just inside each cell
const cellFocus = "relative focus-corners [--focus-inset:3px]";
// one slow, even curve for everything that folds, so the bar glides instead of jumping
const glide = "duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] motion-reduce:transition-none";

/**
 * The floating bar of every signed-in page: logo, a small screen saying where you are, the pages,
 * New project and the account. While `folded` (the page scrolls down) it shrinks to its screen
 * and slides to the right.
 */
export function NavBar({ folded }: { folded: boolean }) {
    const pathname = usePathname();
    const pages = pagesFor(pathname);
    const inAdmin = pathname.startsWith("/admin");
    const { data: user } = useCurrentUser();
    const username = user?.username || "Producer";

    const [panel, setPanel] = useState<Panel>(null);
    const [panelPath, setPanelPath] = useState(pathname);
    const [focused, setFocused] = useState(false);
    const [pinned, setPinned] = useState(false);
    const [wasFolded, setWasFolded] = useState(folded);
    const [newProject, setNewProject] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);

    // a new page closes what was open
    if (panelPath !== pathname) {
        setPanelPath(pathname);
        setPanel(null);
    }
    // back at the top, nothing needs holding open any more
    if (wasFolded !== folded) {
        setWasFolded(folded);
        if (!folded) setPinned(false);
    }

    const open = !folded || focused || pinned || panel !== null;

    // opened by hand while folded, it folds again at the next scroll
    useEffect(() => {
        if (!pinned) return;
        const unpin = () => setPinned(false);
        document.addEventListener("scroll", unpin, { capture: true, once: true });
        return () => document.removeEventListener("scroll", unpin, { capture: true });
    }, [pinned]);

    useEffect(() => {
        if (!panel) return;
        const onPointerDown = (event: PointerEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) setPanel(null);
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            setPanel(null);
            rootRef.current?.querySelector<HTMLElement>("[aria-expanded='true']")?.focus();
        };
        document.addEventListener("pointerdown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [panel]);

    const openNewProject = () => {
        setPanel(null);
        setNewProject(true);
    };
    const toggle = (next: Exclude<Panel, null>) => setPanel((current) => (current === next ? null : next));
    const onBlur = (event: FocusEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
    };

    return (
        <>
            <div className="pointer-events-none absolute inset-x-0 top-5 z-40 flex px-3 lg:px-6">
                {/* two springs around the bar: the left one lets go when folded, so the bar glides left,
                    and comes back to the centre as soon as it opens again */}
                <span aria-hidden="true" className={cn("hidden transition-[flex-grow] lg:block", glide, open ? "grow" : "grow-0")} />
                <div
                    ref={rootRef}
                    onMouseEnter={() => folded && setPinned(true)}
                    onFocus={(event) => setFocused(isKeyboardFocus(event.target))}
                    onBlur={onBlur}
                    className={cn(
                        "pointer-events-auto relative flex h-15 w-full items-stretch border border-line bg-background-secondary shadow-[5px_5px_0_var(--panel-shadow)] lg:w-auto lg:shrink-0",
                        // at night the bar sits one step lighter than the page, like a device set on the desk
                        "dark:border-foreground/25 dark:bg-background-tertiary"
                    )}
                >
                    <Link href="/dashboard" aria-label="StemHub home" className={cn("flex min-w-15 shrink-0 items-center justify-center border-r border-line px-4 text-foreground", cellFocus)}>
                        {/* the three notes light up Lime at night, as on the favicon */}
                        <BrandFigure className="h-7 w-auto" notesClassName="dark:fill-primary" />
                        {/* the full name while open, the figure alone once folded */}
                        <Fold open={open} className="hidden lg:block">
                            <Wordmark className="pl-2.5 text-lg" />
                        </Fold>
                    </Link>

                    {/* the phone always shows the screen; on a computer it stands in for the pages once folded */}
                    <div className="flex min-w-0 flex-1 items-center justify-center px-2.5 lg:hidden">
                        <Screen />
                    </div>
                    <Fold open={!open} className="hidden lg:block">
                        <div className="flex h-15 w-60 items-center px-2.5">
                            <Screen />
                        </div>
                    </Fold>

                    <Fold open={open} className="hidden lg:block">
                        <div className="flex h-15 items-stretch">
                            <PageTabs pages={pages} pathname={pathname} label={inAdmin ? "Admin" : "Main"} />
                            <div className="flex items-center border-r border-line px-4">
                                {inAdmin ? (
                                    <ModeSwitch />
                                ) : (
                                    <>
                                        {/* the label needs room the bar only has on wide screens */}
                                        <span className="xl:hidden">
                                            <Button size="sm" square aria-label="New project" icon={<Plus size={16} aria-hidden="true" />} onClick={openNewProject} />
                                        </span>
                                        <span className="hidden xl:block">
                                            <Button size="sm" icon={<Plus size={16} aria-hidden="true" />} onClick={openNewProject}>
                                                New project
                                            </Button>
                                        </span>
                                    </>
                                )}
                            </div>
                            <button
                                type="button"
                                aria-expanded={panel === "account"}
                                aria-label={`Account: ${username}`}
                                onClick={() => toggle("account")}
                                className={cn("flex w-15 shrink-0 items-center justify-center hover:bg-foreground/5", cellFocus)}
                            >
                                {user ? (
                                    <Avatar src={user.avatar_url} alt="" name={username} className="size-8 object-cover" />
                                ) : (
                                    <span aria-hidden="true" className="size-8 bg-foreground/10" />
                                )}
                            </button>
                        </div>
                    </Fold>

                    <Fold open={!open} className="hidden lg:block">
                        <button
                            type="button"
                            aria-label="Show the menu"
                            onClick={() => setPinned(true)}
                            className={cn("flex h-15 w-12 items-center justify-center border-l border-line text-foreground-muted hover:text-foreground", cellFocus)}
                        >
                            <ChevronDown size={16} aria-hidden="true" />
                        </button>
                    </Fold>

                    <button
                        type="button"
                        aria-expanded={panel === "menu"}
                        aria-label={panel === "menu" ? "Close menu" : "Open menu"}
                        onClick={() => toggle("menu")}
                        className={cn("flex w-13 shrink-0 items-center justify-center text-foreground lg:hidden", cellFocus)}
                    >
                        {panel === "menu" ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
                    </button>

                    {panel === "account" && (
                        <div className="absolute top-[calc(100%+0.75rem)] right-0 z-50 w-72 border border-line bg-background-secondary shadow-[5px_5px_0_var(--panel-shadow)] dark:border-foreground/25 dark:bg-background-tertiary">
                            <AccountMenu inAdmin={inAdmin} onNavigate={() => setPanel(null)} />
                        </div>
                    )}
                    {panel === "menu" && (
                        <div className="absolute inset-x-0 top-[calc(100%+0.75rem)] z-50 border border-line bg-background-secondary shadow-[5px_5px_0_var(--panel-shadow)] dark:border-foreground/25 dark:bg-background-tertiary">
                            <nav aria-label={inAdmin ? "Admin" : "Main"} className="grid grid-cols-2 gap-1 p-2">
                                {pages.map((page) => (
                                    <PageTile key={page.href} page={page} active={isActive(page.href, pathname)} />
                                ))}
                                {user?.is_admin && !inAdmin && (
                                    <PageTile page={{ name: "Admin", href: "/admin", icon: KeyIcon }} active={false} />
                                )}
                            </nav>
                            {inAdmin ? (
                                <div className="flex px-2 pb-2">
                                    <ModeSwitch />
                                </div>
                            ) : (
                                <div className="px-2 pb-2">
                                    <Button size="sm" icon={<Plus size={16} aria-hidden="true" />} className="w-full" onClick={openNewProject}>
                                        New project
                                    </Button>
                                </div>
                            )}
                            <AccountStrip onNavigate={() => setPanel(null)} />
                        </div>
                    )}
                </div>
                <span aria-hidden="true" className="hidden grow lg:block" />
            </div>
            <NewProjectModal open={newProject} onClose={() => setNewProject(false)} />
        </>
    );
}

/**
 * Shows or hides its content by sliding its width, measured to the pixel so the motion
 * lasts as long on screen as it does in the code. The content fades out first, then in last.
 */
function Fold({ open, className, children }: { open: boolean; className?: string; children: ReactNode }) {
    const innerRef = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState<number | null>(null);

    useLayoutEffect(() => {
        const inner = innerRef.current;
        if (!inner) return;
        const measure = () => setWidth(inner.offsetWidth);
        measure();
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(measure);
        observer.observe(inner);
        return () => observer.disconnect();
    }, []);

    return (
        <div
            inert={!open}
            className={cn("shrink-0 overflow-hidden transition-[max-width]", glide, className)}
            style={{ maxWidth: open ? (width ?? "none") : 0 }}
        >
            <div
                ref={innerRef}
                className={cn(
                    "w-max transition-opacity motion-reduce:transition-none",
                    open ? "opacity-100 delay-200 duration-300" : "opacity-0 duration-200"
                )}
            >
                {children}
            </div>
        </div>
    );
}

/** The pages, with corner marks around the open one that slide and stretch from page to page. */
function PageTabs({ pages, pathname, label }: { pages: NavItem[]; pathname: string; label: string }) {
    const navRef = useRef<HTMLElement>(null);
    const activeHref = pages.find((page) => isActive(page.href, pathname))?.href ?? null;
    const box = useSlidingMark(navRef, "[aria-current='page']", activeHref);

    return (
        <nav ref={navRef} aria-label={label} className="relative flex items-center gap-1 border-r border-line px-3">
            {box && (
                <span
                    aria-hidden="true"
                    className={cn(
                        "absolute top-2.5 h-10",
                        box.animate && "transition-[left,width] duration-500 ease-snap motion-reduce:transition-none"
                    )}
                    style={{ left: box.left, width: box.width }}
                >
                    <Corners className="border-foreground dark:border-primary" />
                </span>
            )}
            {pages.map((page) => (
                <PageLink key={page.href} page={page} active={page.href === activeHref} />
            ))}
        </nav>
    );
}

// a click leaves focus on the link; only keyboard focus should keep the bar open
function isKeyboardFocus(element: Element): boolean {
    try {
        return element.matches(":focus-visible");
    } catch {
        return true;
    }
}

function PageLink({ page, active }: { page: NavItem; active: boolean }) {
    const Icon = page.icon;
    return (
        <Link
            href={page.href}
            aria-current={active ? "page" : undefined}
            className={cn(
                "group relative flex h-10 items-center gap-2.5 px-3 text-nav font-bold uppercase text-foreground-muted",
                cellFocus
            )}
        >
            <span className="flex shrink-0 text-foreground dark:text-primary">
                <Icon size={16} />
            </span>
            <RollingLabel text={page.name} rolled={active} />
        </Link>
    );
}

/**
 * In admin, a two-way mode switch instead of a "back" link: STUDIO · ADMIN, the lit side
 * is where you are. Pressing STUDIO slides the light over, then opens the app.
 */
function ModeSwitch() {
    const router = useRouter();
    const [leaving, setLeaving] = useState(false);

    useEffect(() => {
        if (!leaving) return;
        const timer = setTimeout(() => router.push("/dashboard"), MODE_GLIDE);
        return () => clearTimeout(timer);
    }, [leaving, router]);

    const side = "relative z-10 flex h-full items-center px-3 text-xs font-extrabold tracking-[0.14em] uppercase transition-colors duration-300";
    return (
        <div role="group" aria-label="Mode" className="dark relative flex h-10 items-center bg-well p-1 shadow-[inset_0_2px_0_var(--well-edge),inset_0_0_0_1px_var(--line)]">
            {/* the lit window slides under the side in use */}
            <span
                aria-hidden="true"
                className={cn(
                    "absolute inset-y-1 w-[calc(50%-0.25rem)] bg-foreground/10 shadow-[inset_0_0_0_1px_var(--line)] transition-[left] duration-300 ease-snap motion-reduce:transition-none",
                    leaving ? "left-1" : "left-1/2"
                )}
            />
            <button
                type="button"
                onClick={() => setLeaving(true)}
                className={cn(side, "w-1/2 justify-center", leaving ? "text-accent" : "text-foreground-muted hover:text-foreground", cellFocus)}
            >
                Studio
            </button>
            <span aria-current="page" className={cn(side, "w-1/2 justify-center", leaving ? "text-foreground-muted" : "text-accent")}>
                Admin
            </span>
        </div>
    );
}

// how long the mode switch's light takes to slide over, in ms (matches duration-300)
const MODE_GLIDE = 300;

/** A page as a big square key, for the phone menu. */
function PageTile({ page, active }: { page: NavItem; active: boolean }) {
    const Icon = page.icon;
    return (
        <Link
            href={page.href}
            aria-current={active ? "page" : undefined}
            className={cn(
                "relative flex h-14 items-center gap-3 px-3 text-nav font-bold uppercase",
                cellFocus,
                active ? "text-foreground" : "text-foreground-muted hover:bg-foreground/5"
            )}
        >
            {active && <Corners className="border-foreground dark:border-primary" />}
            <span className="flex shrink-0 text-foreground dark:text-primary">
                <Icon size={16} />
            </span>
            {page.name}
        </Link>
    );
}

function Screen() {
    const pathname = usePathname();
    return (
        <Suspense fallback={<NavScreen page={currentPageName(pathname)} meta={null} />}>
            <CurrentScreen />
        </Suspense>
    );
}

/** The page's name, and the project's when one is open. */
function CurrentScreen() {
    const pathname = usePathname();
    const projectId = useSearchParams().get("id");
    const page = currentPageName(pathname);
    if (pathname.startsWith("/projects") && projectId) return <ProjectScreen projectId={projectId} page={page} />;
    return <NavScreen page={page} meta={null} />;
}

function ProjectScreen({ projectId, page }: { projectId: string; page: string }) {
    const { data } = useProjectSummary(projectId, null);
    return <NavScreen page={page} meta={data?.summary.project.name ?? null} />;
}

// always dark like a real screen, whatever the theme
function NavScreen({ page, meta }: { page: string; meta: string | null }) {
    return (
        <div
            className={cn(
                "dark flex h-10 w-full min-w-0 items-center gap-3 bg-well px-3 shadow-[inset_0_2px_0_var(--well-edge),inset_0_0_0_1px_var(--line)]",
                meta ? "justify-between" : "justify-center"
            )}
        >
            <span className="flex min-w-0 items-center gap-2.5">
                {/* a power LED, so the folded bar still catches the eye */}
                <span aria-hidden="true" className="size-1.5 shrink-0 bg-primary" />
                <span className="text-xs font-extrabold tracking-[0.14em] text-accent uppercase">{page}</span>
            </span>
            {meta && <span title={meta} className="min-w-0 truncate caps-label text-foreground-muted tabular-nums">{meta}</span>}
        </div>
    );
}
