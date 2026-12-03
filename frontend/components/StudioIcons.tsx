import type { ReactNode } from "react";

// Icons drawn from studio objects, square-cornered like the rest of the kit.
// They take the text colour, so a parent sets Lime, Ink or grey.

type IconProps = { size?: number; className?: string };

function Icon({ size = 18, className, children }: IconProps & { children: ReactNode }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 18 18"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="square"
            aria-hidden="true"
            className={className}
        >
            {children}
        </svg>
    );
}

/** Four drum pads, one lit: the overview of everything. */
export function PadsIcon(props: IconProps) {
    return (
        <Icon {...props}>
            <rect x="2" y="2" width="6" height="6" fill="currentColor" stroke="none" />
            <rect x="10.75" y="2.75" width="4.5" height="4.5" />
            <rect x="2.75" y="10.75" width="4.5" height="4.5" />
            <rect x="10.75" y="10.75" width="4.5" height="4.5" />
        </Icon>
    );
}

/** Clips on an arrangement: the projects. */
export function ClipsIcon(props: IconProps) {
    return (
        <Icon {...props}>
            <rect x="1.75" y="2.75" width="9" height="3" />
            <rect x="6" y="7" width="11" height="4.5" fill="currentColor" stroke="none" />
            <rect x="1.75" y="12.75" width="6" height="3" />
        </Icon>
    );
}

/** The three signal bars of the logo: going out to find music. */
export function SignalIcon(props: IconProps) {
    return (
        <Icon {...props}>
            <rect x="2" y="11" width="3" height="5" fill="currentColor" stroke="none" />
            <rect x="7.5" y="3" width="3" height="13" fill="currentColor" stroke="none" />
            <rect x="13" y="7" width="3" height="9" fill="currentColor" stroke="none" />
        </Icon>
    );
}

/** Three faders at different levels: the settings. */
export function FadersIcon(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M4 2v14M9 2v14M14 2v14" />
            <rect x="2" y="9" width="4" height="3" fill="currentColor" stroke="none" />
            <rect x="7" y="4" width="4" height="3" fill="currentColor" stroke="none" />
            <rect x="12" y="11" width="4" height="3" fill="currentColor" stroke="none" />
        </Icon>
    );
}

/** A log: lines of events, the newest one lit. */
export function LogIcon(props: IconProps) {
    return (
        <Icon {...props}>
            <rect x="2" y="3" width="3" height="3" fill="currentColor" stroke="none" />
            <rect x="2" y="7.5" width="3" height="3" fill="currentColor" stroke="none" opacity={0.4} />
            <rect x="2" y="12" width="3" height="3" fill="currentColor" stroke="none" opacity={0.4} />
            <path d="M8 4.5h8M8 9h6M8 13.5h7" />
        </Icon>
    );
}

/** A viewfinder: four corners around a pad, to spot something new. */
export function FinderIcon(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M2 6V2h4M12 2h4v4M16 12v4h-4M6 16H2v-4" />
            <rect x="7" y="7" width="4" height="4" fill="currentColor" stroke="none" />
        </Icon>
    );
}

/** Two square avatars side by side: other producers. */
export function PeopleIcon(props: IconProps) {
    return (
        <Icon {...props}>
            <rect x="2.75" y="5.75" width="7.5" height="7.5" />
            <rect x="8" y="3" width="8" height="8" fill="currentColor" stroke="none" />
        </Icon>
    );
}

/** One square avatar: your profile. */
export function ProfileIcon(props: IconProps) {
    return (
        <Icon {...props}>
            <rect x="6" y="2" width="6" height="6" fill="currentColor" stroke="none" />
            <rect x="2.75" y="10.75" width="12.5" height="4.5" />
        </Icon>
    );
}

/** The studio key, which opens every room: the admin pages. */
export function KeyIcon(props: IconProps) {
    return (
        <Icon {...props}>
            <rect x="1.75" y="5.75" width="6.5" height="6.5" />
            <path d="M8.25 9H16.5M13 9v3M16 9v2.5" />
        </Icon>
    );
}

/** A door frame and an arrow out, square-cornered: leaving the studio. */
export function ExitIcon(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M7 2.75H2.75v12.5H7M7.5 9h8M12.5 5.5L16 9l-3.5 3.5" strokeLinejoin="miter" />
        </Icon>
    );
}

/** A full disc, like a knob turned all the way: day. */
export function DayIcon(props: IconProps) {
    return (
        <Icon {...props}>
            <circle cx="9" cy="9" r="7" fill="currentColor" stroke="none" />
        </Icon>
    );
}

/** A half disc: night. */
export function NightIcon(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M9 2a7 7 0 0 0 0 14z" fill="currentColor" stroke="none" />
            <circle cx="9" cy="9" r="6.25" />
        </Icon>
    );
}
