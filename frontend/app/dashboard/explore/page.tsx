"use client";

import { useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { FinderIcon, LogIcon, PeopleIcon } from "@/components/StudioIcons";
import { cn } from "@/lib/utils";
import { CommunityTab } from "./components/CommunityTab";
import { DiscoverTab } from "./components/DiscoverTab";
import { FeedTab } from "./components/FeedTab";

const TABS = [
    { id: "feed", label: "Activity feed", short: "Feed", icon: LogIcon },
    { id: "discover", label: "Discover", short: "Discover", icon: FinderIcon },
    { id: "community", label: "Community", short: "Community", icon: PeopleIcon },
] as const;

type Tab = (typeof TABS)[number]["id"];

export default function ExplorePage() {
    const reduceMotion = useReducedMotion();
    const [tab, setTab] = useState<Tab>("feed");
    // 1 when moving right, -1 when moving left, so the pages slide the way you went
    const [direction, setDirection] = useState(1);
    const index = TABS.findIndex(({ id }) => id === tab);

    const select = (next: Tab) => {
        setDirection(TABS.findIndex(({ id }) => id === next) >= index ? 1 : -1);
        setTab(next);
    };

    const onKeyDown = (event: KeyboardEvent) => {
        const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (!step) return;
        const next = TABS[(index + step + TABS.length) % TABS.length].id;
        select(next);
        document.getElementById(`explore-tab-${next}`)?.focus();
    };

    const offset = reduceMotion ? 0 : 48;

    return (
        <div className="mx-auto flex max-w-7xl flex-col gap-10">
            <header className="flex flex-col items-center gap-3 pt-4 text-center">
                <p className="caps-label text-foreground-muted">Open stems / Open minds</p>
                <h1 className="font-display text-hero font-extrabold lining-nums uppercase">
                    E<span className="inline-block -rotate-3 bg-primary px-[0.08em] text-primary-foreground">x</span>plore
                </h1>
            </header>

            {/* a three-way switch: the Lime block slides under the page you pick */}
            <div
                role="tablist"
                aria-label="Explore"
                onKeyDown={onKeyDown}
                className="relative mx-auto grid w-full max-w-xl grid-cols-3 border border-line p-1"
            >
                <span
                    aria-hidden="true"
                    className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] bg-primary transition-transform duration-300 ease-brand motion-reduce:transition-none"
                    style={{ transform: `translateX(${index * 100}%)` }}
                />
                {TABS.map(({ id, label, short, icon: Icon }) => (
                    <button
                        key={id}
                        type="button"
                        role="tab"
                        id={`explore-tab-${id}`}
                        aria-selected={tab === id}
                        tabIndex={tab === id ? 0 : -1}
                        aria-controls="explore-panel"
                        aria-label={label}
                        onClick={() => select(id)}
                        className={cn(
                            "relative flex h-11 items-center justify-center gap-2 px-2 caps-label transition-colors duration-300",
                            "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground",
                            tab === id ? "text-primary-foreground" : "text-foreground-muted hover:text-foreground",
                        )}
                    >
                        <Icon size={16} className="hidden shrink-0 sm:block" />
                        {/* a phone only has room for the short name */}
                        <span aria-hidden="true" className="truncate sm:hidden">
                            {short}
                        </span>
                        <span aria-hidden="true" className="hidden truncate sm:inline">
                            {label}
                        </span>
                    </button>
                ))}
            </div>

            <div className="overflow-x-clip">
                <AnimatePresence mode="wait" initial={false} custom={direction}>
                    <motion.div
                        key={tab}
                        role="tabpanel"
                        id="explore-panel"
                        aria-labelledby={`explore-tab-${tab}`}
                        custom={direction}
                        variants={{
                            enter: (way: number) => ({ opacity: 0, x: way * offset }),
                            center: { opacity: 1, x: 0 },
                            // the leaving page reads the new direction through AnimatePresence's custom
                            exit: (way: number) => ({ opacity: 0, x: -way * offset }),
                        }}
                        initial="enter"
                        animate="center"
                        exit="exit"
                        transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
                    >
                        {tab === "feed" && <FeedTab />}
                        {tab === "discover" && <DiscoverTab />}
                        {tab === "community" && <CommunityTab />}
                    </motion.div>
                </AnimatePresence>
            </div>
        </div>
    );
}
