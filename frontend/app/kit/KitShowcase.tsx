"use client";

import { Suspense, useState, type ReactNode } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { AccountMenu } from "@/components/AccountMenu";
import { NavBar } from "@/components/NavBar";
import { ClipsIcon, DayIcon, ExitIcon, FadersIcon, FinderIcon, KeyIcon, LogIcon, NightIcon, PadsIcon, PeopleIcon, ProfileIcon, SignalIcon } from "@/components/StudioIcons";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/Checkbox";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { Corners } from "@/components/ui/Corners";
import { DevicePanel } from "@/components/ui/DevicePanel";
import { DeviceScreen } from "@/components/ui/DeviceScreen";
import { Dialog } from "@/components/ui/Dialog";
import { DirectionLink } from "@/components/ui/DirectionLink";
import { ErrorState } from "@/components/ui/ErrorState";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { LoadingSteps } from "@/components/ui/LoadingSteps";
import { Pagination } from "@/components/ui/Pagination";
import { RollingLabel } from "@/components/ui/RollingLabel";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { Select } from "@/components/ui/Select";
import { StatGrid } from "@/components/ui/StatGrid";
import { StatusLed } from "@/components/ui/StatusLed";
import { StepGrid } from "@/components/ui/StepGrid";
import { Textarea } from "@/components/ui/Textarea";
import { cn } from "@/lib/utils";

const SECTIONS = ["Button", "Badge", "ChoiceChips", "Fields", "Select", "Card", "Avatar", "StatusLed", "StatGrid", "StepGrid", "Device", "Dialog", "DirectionLink", "Loading and errors", "Pagination", "Motion", "Studio icons", "NavBar", "AccountMenu", "ThemeSwitch"];

const FILTERS = [
    { value: "all", label: "All" },
    { value: "mine", label: "Mine" },
    { value: "shared", label: "Shared" },
] as const;

const GENRES = [
    { value: "house", label: "House" },
    { value: "trap", label: "Trap", hint: "808s and hi-hats" },
    { value: "ambient", label: "Ambient" },
] as const;

// what each icon stands for in the app
const ICONS = [
    { Icon: PadsIcon, label: "Overview" },
    { Icon: ClipsIcon, label: "Projects" },
    { Icon: SignalIcon, label: "Explore" },
    { Icon: FadersIcon, label: "Settings" },
    { Icon: LogIcon, label: "Feed" },
    { Icon: FinderIcon, label: "Discover" },
    { Icon: PeopleIcon, label: "Community" },
    { Icon: ProfileIcon, label: "Profile" },
    { Icon: KeyIcon, label: "Admin" },
    { Icon: ExitIcon, label: "Log out" },
    { Icon: DayIcon, label: "Day" },
    { Icon: NightIcon, label: "Night" },
];

const ACTIVITY = [0, 1, 0, 2, 3, 1, 0, 0, 2, 2, 3, 3, 1, 0, 1, 2];
const METER = [3, 3, 3, 2, 2, 2, 1, 1, 1, 0, 0, 0];

// "Loading and errors" -> "loading-and-errors", so the links at the top can jump to it
const anchor = (name: string) => name.toLowerCase().replaceAll(" ", "-");

// `wide` puts the example under the text, for what needs the whole width
function Section({ name, use, wide = false, children }: { name: string; use: string; wide?: boolean; children: ReactNode }) {
    return (
        <section id={anchor(name)} className={cn("grid scroll-mt-8 gap-6 border-t border-line py-10", !wide && "lg:grid-cols-[15rem_minmax(0,1fr)]")}>
            <div className="flex flex-col gap-2">
                <h2 className="text-sm font-bold">{name}</h2>
                <p className="text-sm text-foreground-muted">{use}</p>
            </div>
            <div className="flex min-w-0 flex-col gap-6">{children}</div>
        </section>
    );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex flex-col gap-3">
            <span className="caps-label text-foreground-muted">{label}</span>
            <div className="flex flex-wrap items-center gap-3">{children}</div>
        </div>
    );
}

export function KitShowcase() {
    const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("all");
    const [tab, setTab] = useState<(typeof FILTERS)[number]["value"]>("mine");
    const [genre, setGenre] = useState<(typeof GENRES)[number]["value"] | "">("");
    const [dialogOpen, setDialogOpen] = useState(false);
    const [page, setPage] = useState(0);
    const [count, setCount] = useState(128);

    return (
        <main className="mx-auto max-w-6xl px-6 py-12">
            <header className="flex flex-wrap items-end justify-between gap-6 pb-8">
                <div className="flex flex-col gap-3">
                    <h1 className="font-display text-title font-extrabold lining-nums uppercase">Kit</h1>
                    <p className="max-w-xl text-sm text-foreground-muted">
                        Everything in components/ui, live. Switch the theme to check both. The rules are in docs/FRONTEND_KIT.md.
                    </p>
                </div>
                <ThemeSwitch compact className="gap-1" />
            </header>

            <nav aria-label="Components" className="flex flex-wrap gap-x-4 gap-y-2 pb-8">
                {SECTIONS.map((name) => (
                    <a key={name} href={`#${anchor(name)}`} className="text-sm text-foreground-muted transition-colors hover:text-foreground">
                        {name}
                    </a>
                ))}
            </nav>

            <Section name="Button" use="Primary is the one thing to do on the screen, so one per page. The rest stay secondary or ghost.">
                <Row label="Variants">
                    <Button>Save</Button>
                    <Button variant="secondary">Cancel</Button>
                    <Button variant="ghost">Skip</Button>
                    <Button variant="danger" icon={<Trash2 size={16} aria-hidden="true" />}>
                        Delete
                    </Button>
                    <Button variant="remove">Remove</Button>
                    <Button variant="icon" aria-label="Close">
                        <X size={16} aria-hidden="true" />
                    </Button>
                </Row>
                <Row label="Sizes and states">
                    <Button size="sm">Small</Button>
                    <Button size="lg" icon={<Plus size={16} aria-hidden="true" />}>
                        Large
                    </Button>
                    <Button loading>Saving</Button>
                    <Button disabled>Disabled</Button>
                </Row>
            </Section>

            <Section name="Badge" use="Short status or metadata, in caps. Accent only for what's new or needs a look.">
                <Row label="Tones">
                    <Badge tone="accent">New</Badge>
                    <Badge>FL Studio</Badge>
                    <Badge tone="inverse">Main</Badge>
                    <Badge tone="danger">Failed</Badge>
                </Row>
            </Section>

            <Section name="ChoiceChips" use="Pick one option out of a few. Joined for filters and tabs, separate chips for a free choice.">
                <ChoiceChips legend="Filter" options={FILTERS} value={filter} onChange={setFilter} />
                <ChoiceChips legend="Joined" variant="joined" options={FILTERS} value={tab} onChange={setTab} />
            </Section>

            <Section name="Fields" use="Always wrap an input in Field: it gives the label, the hint and the error.">
                <div className="grid gap-6 md:grid-cols-2">
                    <Field label="Project name" htmlFor="kit-name" hint={<p className="text-sm text-foreground-muted">You can change it later.</p>}>
                        <Input id="kit-name" placeholder="Night Drive" />
                    </Field>
                    <Field label="Tempo" htmlFor="kit-bpm" error="Between 20 and 300 BPM">
                        <Input id="kit-bpm" defaultValue="999" invalid />
                    </Field>
                    <Field label="Notes" htmlFor="kit-notes">
                        <Textarea id="kit-notes" placeholder="What changed in this version?" />
                    </Field>
                    <div className="flex items-start pt-7">
                        <Checkbox label="Make this project public" />
                    </div>
                </div>
            </Section>

            <Section name="Select" use="Instead of the browser's native select, so it looks the same everywhere.">
                <Select label="Genre" placeholder="Choose a genre" options={GENRES} value={genre} onChange={setGenre} className="max-w-xs" />
            </Section>

            <Section name="Card" use="A plain panel to group things. Interactive when the whole card is a link.">
                <div className="grid gap-4 sm:grid-cols-2">
                    <Card>A card with the default padding.</Card>
                    <Card interactive>Interactive: the border darkens on hover.</Card>
                </div>
            </Section>

            <Section name="Avatar" use="A square with the initials when there's no picture.">
                <Row label="Initials and sizes">
                    <Avatar alt="Dryss" name="Dryss" className="size-8" />
                    <Avatar alt="Kick Drum Kid" name="Kick Drum Kid" className="size-11" />
                    <Avatar alt="Lena" name="Lena" className="size-16" />
                </Row>
            </Section>

            <Section name="StatusLed" use="The state of something, always with its word next to it.">
                <Row label="States">
                    <StatusLed status="active" label="Active" />
                    <StatusLed status="syncing" label="Syncing" />
                    <StatusLed status="failed" label="Failed" />
                    <StatusLed status="idle" label="Accepted" />
                </Row>
            </Section>

            <Section name="StatGrid" use="Key numbers. Flat on dense pages, display for the big ones, console for admin.">
                <StatGrid stats={[{ label: "Projects", value: 12 }, { label: "Versions", value: 148 }, { label: "Storage", value: "2.4", unit: "GB" }]} />
                <StatGrid variant="display" minCellWidth="8rem" stats={[{ label: "Versions", value: 48 }, { label: "Contributors", value: 3 }]} />
                <StatGrid variant="console" minCellWidth="10rem" stats={[{ label: "Users", value: 20 }, { label: "Sign-ups today", value: 4 }]} />
            </Section>

            <Section name="StepGrid" use="Activity over time, like a 16-step sequencer. Bars for a meter.">
                <StepGrid steps={ACTIVITY} label="Versions saved over the last 16 weeks" className="max-w-md" />
                <StepGrid steps={METER} label="Level" shape="bar" className="max-w-xs" />
            </Section>

            <Section name="Device" use="DevicePanel with a DeviceScreen: the hardware moment. One or two per page at most.">
                <DevicePanel label="Project preview" serial="Mixdown" className="max-w-md">
                    <DeviceScreen status="Night Drive" meta="0:42 / 3:18">
                        <StepGrid steps={METER} label="Level" shape="bar" />
                    </DeviceScreen>
                </DevicePanel>
            </Section>

            <Section name="Dialog" use="For a choice that needs focus: confirm, rename, create.">
                <div>
                    <Button variant="secondary" onClick={() => setDialogOpen(true)}>
                        Open the dialog
                    </Button>
                </div>
                <Dialog
                    open={dialogOpen}
                    onClose={() => setDialogOpen(false)}
                    title="Delete V14"
                    footer={
                        <>
                            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
                                Cancel
                            </Button>
                            <Button variant="danger" onClick={() => setDialogOpen(false)}>
                                Delete
                            </Button>
                        </>
                    }
                >
                    V14 is gone for good. The other versions stay.
                </Dialog>
            </Section>

            <Section name="DirectionLink" use="To go somewhere: View all, back to a list. Grey, Lime on hover at night.">
                <Row label="Forward and back">
                    <DirectionLink href="#directionlink">View all</DirectionLink>
                    <DirectionLink href="#directionlink" back>
                        All proposals
                    </DirectionLink>
                </Row>
            </Section>

            <Section name="Loading and errors" use="LoadingSteps while waiting, ErrorState when it fails, with a way to retry.">
                <LoadingSteps label="Loading your projects" />
                <ErrorState error={new Error("The server didn't answer.")} title="Couldn't load your projects" onRetry={() => {}} />
            </Section>

            <Section name="Pagination" use="For lists the API sends a page at a time.">
                <Pagination page={page} pageCount={6} hasNext={page < 5} onChange={setPage} />
            </Section>

            <Section name="Motion" use="Corners mark what's selected, RollingLabel rolls tab names, RollingNumber rolls a figure when it changes.">
                <Row label="Hover them">
                    <button type="button" className="group relative px-5 py-3 text-sm">
                        <Corners reveal className="border-foreground dark:border-primary" />
                        Corners
                    </button>
                    <button type="button" className="group caps-label px-5 py-3 text-foreground-muted">
                        <RollingLabel text="History" rolled={false} />
                    </button>
                </Row>
                <Row label="Click to change">
                    <button type="button" onClick={() => setCount((value) => value + 7)} className="font-display text-figure font-extrabold lining-nums">
                        <RollingNumber value={count} />
                    </button>
                </Row>
            </Section>

            <Section name="Studio icons" use="Objects from the studio, square like the rest. Use them instead of lucide for the app's pages and actions. Lime at night, black by day.">
                <div className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-6">
                    {ICONS.map(({ Icon, label }) => (
                        <div key={label} className="flex flex-col items-center gap-2">
                            <Icon size={22} className="text-foreground dark:text-primary" />
                            <span className="caps-label text-foreground-muted">{label}</span>
                        </div>
                    ))}
                </div>
            </Section>

            <Section name="NavBar" wide use="The floating bar over every signed-in page. AppShell folds it on scroll, you shouldn't need it elsewhere.">
                {/* the bar places itself at the top of its parent, so each one gets its own box */}
                <Suspense>
                    <Row label="Open">
                        <div className="relative h-24 w-full border border-dashed border-line">
                            <NavBar folded={false} />
                        </div>
                    </Row>
                    <Row label="Folded, hover it">
                        <div className="relative h-24 w-full border border-dashed border-line">
                            <NavBar folded />
                        </div>
                    </Row>
                </Suspense>
            </Section>

            <Section name="AccountMenu" use="What opens behind the avatar in the bar: profile, storage, theme, log out.">
                <div className="w-72 border border-line bg-background-secondary">
                    <AccountMenu inAdmin={false} />
                </div>
            </Section>

            <Section name="ThemeSwitch" use="Night and day on a fader. Drag the knob or use the arrow keys. Compact keeps the two ends only.">
                <ThemeSwitch className="max-w-xs" />
                <ThemeSwitch compact className="gap-1" />
            </Section>
        </main>
    );
}
