import { ImageResponse } from "next/og";
import { MARK, MARK_BOX } from "./components/BrandMark";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "StemHub — Du premier son au dernier mix.";
export default function OpengraphImage() {
    return new ImageResponse(
        <div
            style={{
                display: "flex",
                width: "100%",
                height: "100%",
                padding: 80,
                background: "#080809",
                color: "white",
                alignItems: "center",
                justifyContent: "space-between",
            }}
        >
            <div style={{ display: "flex", flexDirection: "column", gap: 72 }}>
                <span style={{ fontSize: 28, letterSpacing: 5 }}>STEMHUB</span>
                <div style={{ display: "flex", flexDirection: "column", fontSize: 86, lineHeight: 1, letterSpacing: -4 }}>
                    <span>Du premier son</span>
                    <span>au dernier mix.</span>
                </div>
                <span style={{ fontSize: 26, color: "#bbb" }}>Gestion de versions pour producteurs</span>
            </div>
            <svg width={338} height={264} viewBox={MARK_BOX}>
                <path d={MARK} fill="#dbfb50" />
            </svg>
        </div>,
        size,
    );
}
