import { getCACertificates, setDefaultCACertificates } from "node:tls";

/**
 * Trusts the certificates the computer trusts, as the app's pages do. An
 * antivirus or a school's network that inspects connections adds its own
 * there; without it the pages would work, and saving wouldn't.
 */
export function trustSystemCertificates(): void {
    try {
        setDefaultCACertificates([...getCACertificates("default"), ...getCACertificates("system")]);
    } catch (error) {
        console.error("Couldn't read the computer's certificates:", error);
    }
}
