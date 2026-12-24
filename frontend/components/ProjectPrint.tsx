/** Stable artwork for projects without an uploaded cover field. */
export function ProjectPrint({ id, className = "" }: { id: string; className?: string }) {
    let hash = 0;
    for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    return <span aria-hidden="true" className={"print " + className} style={{ backgroundImage: "url(/prints/" + (hash % 8) + ".webp?v=2)" }} />;
}
