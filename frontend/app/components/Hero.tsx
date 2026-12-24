"use client";
import { useState, useRef, useEffect } from "react";

import Link from "next/link";
import { ArrowUpRight, ArrowDown, Download, Play, Pause, SkipBack, SkipForward, GitBranch, SlidersHorizontal, Users } from "lucide-react";
import { Stage } from "../showcase/Stage";
import { createMix } from "../showcase/music";
const versions = [
    { title: "Premiers accords", detail: "Piano électrique", time: "18:04" },
    { title: "Section rythmique", detail: "Ajout de la basse et des drums", time: "19:32" },
    { title: "Mix final", detail: "Mélodie et écho", time: "21:08" },
];
const chapters = [
    {
        icon: GitBranch,
        title: "Variantes",
        description: "Teste un nouveau refrain dans une variante séparée. Tu peux retrouver ton mix original à tout moment.",
    },
    {
        icon: SlidersHorizontal,
        title: "Mixeur",
        description:
            "Compare les réglages de deux versions dans FL Studio. Repère les effets ajoutés, retirés ou modifiés, piste par piste.",
    },
    {
        icon: Users,
        title: "Collaboration",
        description: "Invite des producteurs, attribue les rôles et choisis les propositions à intégrer au morceau.",
    },
];
/** hasApp: whether the desktop app can be downloaded yet. */
export default function Hero({ hasApp = false }: { hasApp?: boolean }) {
    const [mode, setMode] = useState(0);
    const [version, setVersion] = useState(2);
    const [playing, setPlaying] = useState(false);
    const [error, setError] = useState(false);
    const historyPanel = useRef<HTMLDivElement>(null);
    const [pastDemo, setPastDemo] = useState(false);
    useEffect(() => {
        if (!historyPanel.current || !("IntersectionObserver" in window)) return;
        const observer = new IntersectionObserver(([entry]) => setPastDemo(entry.boundingClientRect.bottom <= 82), {
            rootMargin: "-81px 0px 0px",
        });
        observer.observe(historyPanel.current);
        return () => observer.disconnect();
    }, []);
    const mix = useRef<ReturnType<typeof createMix> | null>(null);
    useEffect(
        () => () => {
            void mix.current?.close();
            mix.current = null;
        },
        [],
    );
    async function listen(index: number, play: boolean) {
        setVersion(index);
        try {
            if (play) mix.current ??= createMix();
            mix.current?.setVersion(index);
            if (play) await mix.current?.play();
            else await mix.current?.pause();
            setPlaying(play);
            setError(false);
        } catch {
            setPlaying(false);
            setError(true);
        }
    }

    const controls = { playing, version, mode, beat: () => mix.current?.beat() ?? 0 };
    const toggle = () => listen(version, !playing);
    const label = playing ? "Mettre en pause" : "Écouter Afterglow";
    const PlaybackIcon = playing ? Pause : Play;
    return (
        <>
            <section className="overture" aria-labelledby="opening-title" data-playing={playing}>
                <Stage scene="ocean" {...controls} />
                <div className="overture-copy">
                    <h1 id="opening-title">
                        Du premier son
                        <br />
                        au dernier mix.
                    </h1>
                    <p>StemHub garde chaque version de tes projets FL Studio. Compare, rouvre et crée à plusieurs.</p>
                    <div className="overture-links">
                        <Link href="/beta" className="join">
                            Rejoindre la bêta <ArrowUpRight size={18} />
                        </Link>
                        {hasApp && (
                            <Link href="/download" className="enter">
                                Télécharger l’app <Download size={16} />
                            </Link>
                        )}
                    </div>
                </div>
                <div className="overture-foot frame">
                    <div className="audition">
                        <button className="audition-play" aria-label={label} onClick={toggle}>
                            <PlaybackIcon size={15} fill="currentColor" />
                        </button>
                        <div aria-live="polite">
                            <strong>{playing ? "Afterglow" : "Écouter la démo"}</strong>
                            <small>
                                V0{version + 1} · {versions[version].title}
                            </small>
                        </div>
                        <button aria-label="Version précédente" onClick={() => listen((version + 2) % 3, playing)}>
                            <SkipBack size={14} fill="currentColor" />
                        </button>
                        <button aria-label="Version suivante" onClick={() => listen((version + 1) % 3, playing)}>
                            <SkipForward size={14} fill="currentColor" />
                        </button>
                    </div>
                    <a className="descend" href="#how" aria-label="Découvrir StemHub">
                        <ArrowDown size={19} />
                    </a>
                    <Link className="premiere" href="/beta">
                        <i /> Bêta · Printemps 2027
                    </Link>
                </div>
                {error && <p role="alert">Lecture audio indisponible dans ce navigateur.</p>}
            </section>
            <section id="how" className="chapter frame listening">
                <Stage scene="loop" {...controls} />
                <div className="chapter-copy">
                    <div className="eyebrow">
                        <span>01</span> Historique
                    </div>
                    <h2>
                        Écoute ce
                        <br />
                        qui a changé.
                    </h2>
                    <p>
                        Trois versions d’Afterglow, de la première boucle au mix final. Passe de l’une à l’autre sans perdre le tempo.
                    </p>
                    <div className="takes" ref={historyPanel}>
                        {versions.map((item, i) => (
                            <button key={item.title} aria-pressed={version === i} onClick={() => listen(i, i !== version || !playing)}>
                                <span className="take-icon">
                                    {playing && version === i ? (
                                        <Pause size={13} fill="currentColor" />
                                    ) : (
                                        <Play size={12} fill="currentColor" />
                                    )}
                                </span>
                                <span>
                                    {item.title}
                                    <small>{item.detail}</small>
                                </span>
                                <time>{item.time}</time>
                            </button>
                        ))}
                    </div>
                </div>
            </section>
            <section id="features" className="chapter frame process">
                <div className="chapter-copy">
                    <div className="eyebrow">
                        <span>02</span> Production
                    </div>
                    <h2>
                        Essaie une
                        <br />
                        autre piste.
                    </h2>
                    <div className="modes">
                        {chapters.map(({ title, icon: Icon, description }, i) => (
                            <div key={title}>
                                <button aria-expanded={mode === i} aria-controls={"topic-" + i} onClick={() => setMode(i)}>
                                    <Icon size={18} />
                                    {title}
                                    <ArrowUpRight size={17} />
                                </button>
                                <div id={"topic-" + i} aria-hidden={mode !== i}>
                                    <p>{description}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                <Stage scene="tracks" {...controls} />
            </section>
            {playing && pastDemo && (
                <button className="floating-audio" onClick={toggle} aria-label="Mettre Afterglow en pause">
                    <Pause size={14} fill="currentColor" />
                    Afterglow · V0{version + 1}
                </button>
            )}
        </>
    );
}
