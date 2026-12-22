import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";

/**
 * A page only the website has (beta, terms, privacy): opened in the browser
 * (the main process sends new windows there), and the app stays where it was.
 */
export function WebOnlyPage() {
    const location = useLocation();
    const navigate = useNavigate();
    // StrictMode runs effects twice in development: open the page once per visit
    const openedFor = useRef<string | null>(null);

    useEffect(() => {
        if (openedFor.current === location.key) return;
        openedFor.current = location.key;
        window.open(location.pathname + location.search + location.hash, "_blank");
        // React Router numbers the history entries it made: back if there is one to go to
        const index = (window.history.state as { idx?: number } | null)?.idx ?? 0;
        if (index > 0) navigate(-1);
        else navigate("/dashboard", { replace: true });
    }, [location, navigate]);

    return null;
}
