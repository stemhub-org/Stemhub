import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PrivacyPage from "@/app/privacy/page";
import TermsPage from "@/app/terms/page";
import { formatLongDate } from "@/lib/time";
import { PRIVACY_POLICY_VERSION, TERMS_VERSION } from "@/lib/legal";

describe("legal pages", () => {
    it.each([
        [TermsPage, "Conditions d’utilisation", TERMS_VERSION],
        [PrivacyPage, "Politique de confidentialité", PRIVACY_POLICY_VERSION],
    ])("shows its title and the version users accept", (Page, title, version) => {
        render(<Page />);
        expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
        expect(screen.getByText(formatLongDate(version), { selector: "time" })).toBeTruthy();
    });
});
