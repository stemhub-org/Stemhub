// Mirrors the backend's rules (backend/src/stemhub/schemas.py) so forms can
// explain a problem before calling the server. The backend stays the judge.

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 32;
export const PASSWORD_MIN_LENGTH = 8;
// bcrypt's limit: the backend refuses longer passwords.
export const PASSWORD_MAX_BYTES = 72;

export function usernameError(username: string): string | null {
    const length = username.trim().replace(/\s+/g, " ").length;
    if (length < USERNAME_MIN_LENGTH || length > USERNAME_MAX_LENGTH) {
        return `Le nom d’utilisateur doit faire entre ${USERNAME_MIN_LENGTH} et ${USERNAME_MAX_LENGTH} caractères.`;
    }
    return null;
}

export function newPasswordError(password: string): string | null {
    if (password.length < PASSWORD_MIN_LENGTH) {
        return `Le mot de passe doit faire au moins ${PASSWORD_MIN_LENGTH} caractères.`;
    }
    if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
        return `Le mot de passe est trop long (${PASSWORD_MAX_BYTES} octets au maximum).`;
    }
    return null;
}
