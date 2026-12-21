type HeadingProps = { lead: string; accent: string; count?: number };
export function SectionHeading({ lead, accent, count }: HeadingProps) {
    return (
        <h1 className="section-heading">
            {lead} <em>{accent}</em>
            {count !== undefined && <sup>{count}</sup>}
        </h1>
    );
}
