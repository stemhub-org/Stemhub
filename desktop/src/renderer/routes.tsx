// The web app's signed-in pages and sign-in pages, from frontend/app, on the
// same paths as on the website.
import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation, type RouteObject } from "react-router";
import AdminLayout from "@/app/admin/layout";
import AdminPage from "@/app/admin/page";
import AdminUsersPage from "@/app/admin/users/page";
import DashboardLayout from "@/app/dashboard/layout";
import DashboardPage from "@/app/dashboard/page";
import ExplorePage from "@/app/dashboard/explore/page";
import ProfilePage from "@/app/dashboard/profile/page";
import DashboardProjectsPage from "@/app/dashboard/projects/page";
import SettingsPage from "@/app/dashboard/settings/page";
import LoginPage from "@/app/login/page";
import ProjectsLayout from "@/app/projects/layout";
import ProjectPage from "@/app/projects/page";
import HistoryPage from "@/app/projects/history/page";
import PullRequestsPage from "@/app/projects/pull-requests/page";
import RegisterPage from "@/app/register/page";
import { QueryProvider } from "@/components/QueryProvider";
import { ThemeProvider } from "@/components/theme-provider";
import { ToastProvider } from "@/components/ToastProvider";
import { WebOnlyPage } from "./WebOnlyPage";

/** The pages only the website has; they open in the browser. */
export const WEB_ONLY_PATHS = ["/beta", "/terms", "/privacy", "/auth/callback"];

/** What the web's root layout (app/layout.tsx) puts around every page. */
function Root() {
    return (
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
            <QueryProvider>
                <ToastProvider>
                    <Outlet />
                </ToastProvider>
            </QueryProvider>
        </ThemeProvider>
    );
}

/** A Next.js layout (children-based) as a React Router layout route. */
function withLayout(Layout: (props: { children: ReactNode }) => ReactNode) {
    return function LayoutRoute() {
        return (
            <Layout>
                <Outlet />
            </Layout>
        );
    };
}

/** A moved page: same query (?id=…&branch_id=…), new path. */
function MovedTo({ pathname }: { pathname: string }) {
    const { search } = useLocation();
    return <Navigate to={pathname + search} replace />;
}

const Dashboard = withLayout(DashboardLayout);
const Projects = withLayout(ProjectsLayout);
const Admin = withLayout(AdminLayout);

export const routes: RouteObject[] = [
    {
        element: <Root />,
        children: [
            // the website's home is the landing page; the app opens on the dashboard
            { path: "/", element: <Navigate to="/dashboard" replace /> },
            { path: "/login", element: <LoginPage /> },
            { path: "/register", element: <RegisterPage /> },
            {
                path: "/dashboard",
                element: <Dashboard />,
                children: [
                    { index: true, element: <DashboardPage /> },
                    { path: "explore", element: <ExplorePage /> },
                    { path: "profile", element: <ProfilePage /> },
                    { path: "projects", element: <DashboardProjectsPage /> },
                    { path: "settings", element: <SettingsPage /> },
                ],
            },
            {
                path: "/projects",
                element: <Projects />,
                children: [
                    { index: true, element: <ProjectPage /> },
                    { path: "history", element: <HistoryPage /> },
                    { path: "pull-requests", element: <PullRequestsPage /> },
                    // the web's old address of the history page (next.config.ts)
                    { path: "changes", element: <MovedTo pathname="/projects/history" /> },
                ],
            },
            {
                path: "/admin",
                element: <Admin />,
                children: [
                    { index: true, element: <AdminPage /> },
                    { path: "users", element: <AdminUsersPage /> },
                ],
            },
            ...WEB_ONLY_PATHS.map((path) => ({ path, element: <WebOnlyPage /> })),
            { path: "*", element: <Navigate to="/dashboard" replace /> },
        ],
    },
];
