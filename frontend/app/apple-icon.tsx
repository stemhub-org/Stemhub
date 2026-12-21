import { ImageResponse } from "next/og";
import { MARK, TILE_BOX } from "./components/BrandMark";
export const size = { width: 180, height: 180 };
export const contentType = "image/png";
export default function AppleIcon() {
    return new ImageResponse(
        <div style={{ width: "100%", height: "100%", background: "#dbfb50", display: "flex" }}>
            <svg width={180} height={180} viewBox={TILE_BOX}>
                <path d={MARK} fill="#0a0a0a" />
            </svg>
        </div>,
        size,
    );
}
