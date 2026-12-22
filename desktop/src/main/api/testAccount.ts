// For the tests against a real backend: a new account of their own.
import { randomBytes } from "node:crypto";

export async function newAccount(baseUrl: string): Promise<{ token: string; post(path: string, body: unknown): Promise<Response> }> {
    const send = (path: string, body: unknown, token = "") =>
        fetch(new URL(path, baseUrl), { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const name = `desk${randomBytes(4).toString("hex")}`;
    const account = { email: `${name}@example.com`, password: randomBytes(18).toString("base64url") };
    const registered = await send("/auth/register", { ...account, username: name, accept_terms: true });
    if (!registered.ok) throw new Error(await registered.text());
    const signedIn = await send("/auth/login", account);
    if (!signedIn.ok) throw new Error(await signedIn.text());
    const { access_token: token } = (await signedIn.json()) as { access_token: string };
    return { token, post: (path, body) => send(path, body, token) };
}
