// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { trustSystemCertificates } from "./certificates";

const tls = vi.hoisted(() => ({ getCACertificates: vi.fn(), setDefaultCACertificates: vi.fn() }));
vi.mock("node:tls", () => tls);
afterEach(() => vi.resetAllMocks());

it("adds the computer's certificates to the usual ones", () => {
    tls.getCACertificates.mockImplementation((type: string) => [`${type} certificate`]);
    trustSystemCertificates();
    expect(tls.setDefaultCACertificates).toHaveBeenCalledWith(["default certificate", "system certificate"]);
});

it("keeps the usual ones if the computer's can't be read", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    tls.getCACertificates.mockImplementation(() => { throw new Error("locked"); });
    trustSystemCertificates();
    expect(tls.setDefaultCACertificates).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalledOnce();
});
