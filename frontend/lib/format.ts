const number = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/** A byte count in the unit that keeps the number short: "512 o", "1,5 Ko", "5 Mo", "1,5 Go". */
export function formatBytes(bytes: number | null): string {
    if (bytes == null) return "—";
    if (bytes < 1024) return `${bytes}\u00a0o`;
    if (bytes < 1024 ** 2) return `${number.format(bytes / 1024)}\u00a0Ko`;
    if (bytes < 1024 ** 3) return `${number.format(bytes / 1024 ** 2)}\u00a0Mo`;
    return `${number.format(bytes / 1024 ** 3)}\u00a0Go`;
}

/** "1 version", "3 versions": in French, zero is singular ("0 version"). */
export function plural(count: number, one: string, many: string = `${one}s`): string {
    return `${count} ${count < 2 ? one : many}`;
}
