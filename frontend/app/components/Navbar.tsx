"use client";
import Link from "next/link";
import { useState, useRef, useEffect } from "react";
import { Menu, X, ArrowUpRight } from "lucide-react";
import { BrandFigure, Wordmark } from "./BrandMark";
export default function Navbar() {
    const [open, setOpen] = useState(false);
    const [section, setSection] = useState("");
    useEffect(() => {
        const sections = ["how", "features", "pricing", "faq"].map((id) => document.getElementById(id)).filter(Boolean);
        let frame = 0;
        function update() {
            frame = 0;
            const current = sections.findLast((node) => node!.getBoundingClientRect().top <= innerHeight * 0.36);
            setSection(current?.id ?? "");
        }
        function schedule() {
            if (!frame) frame = requestAnimationFrame(update);
        }
        update();
        window.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("resize", schedule);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener("scroll", schedule);
            window.removeEventListener("resize", schedule);
        };
    }, []);
    const toggle = useRef<HTMLButtonElement>(null);
    return (
        <header
            data-scrolled={Boolean(section)}
            className="masthead"
            onKeyDown={(e) => {
                if (e.key === "Escape") {
                    setOpen(false);
                    toggle.current?.focus();
                }
            }}
            onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
            }}
        >
            <div className="frame menu-bar">
                <a href="#top" aria-label="StemHub, accueil" className="signature" onClick={() => setOpen(false)}>
                    <BrandFigure />
                    <Wordmark />
                </a>
                <button
                    className="toggle-menu"
                    ref={toggle}
                    aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
                    aria-expanded={open}
                    aria-controls="lp-links"
                    onClick={() => setOpen(!open)}
                >
                    {open ? <X /> : <Menu />}
                </button>
                <nav id="lp-links" aria-label="Navigation principale" data-open={open} onClick={() => setOpen(false)}>
                    <a href="#how" aria-current={section === "how" ? "location" : undefined}>
                        Écouter
                    </a>
                    <a href="#features" aria-current={section === "features" ? "location" : undefined}>
                        Production
                    </a>
                    <a href="#pricing" aria-current={section === "pricing" ? "location" : undefined}>
                        Tarifs
                    </a>
                    <a href="#faq" aria-current={section === "faq" ? "location" : undefined}>
                        FAQ
                    </a>
                </nav>
                <Link className="enter" href="/login">
                    Connexion <ArrowUpRight size={15} />
                </Link>
            </div>
        </header>
    );
}
