import { BrandFigure } from "@/app/components/BrandMark";
export function Disc() {
    return (
        <span className="disc" aria-hidden="true">
            <span className="foil" />
            <span className="pressing">
                <BrandFigure className="disc-mark" />
                <span>STEMHUB</span>
            </span>
            <span className="hub" />
            <span className="disc-progress" />
        </span>
    );
}
