import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Corners } from "@/components/ui/Corners";
import { useChangelog, useExploreFeed } from "@/lib/queries";
import { formatDateTime, formatTimeAgo } from "@/lib/time";
import { Panel } from "./Panel";

/** New public projects from the producers you follow, and what changed on StemHub. */
export function FeedTab() {
    const feed = useExploreFeed();
    const changelog = useChangelog();

    return (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
            <Panel
                title="Activity feed"
                aside="From producers you follow"
                status={feed}
                isEmpty={feed.data?.length === 0}
                empty="Nothing here yet. This feed shows the new public projects of the producers you follow."
            >
                <ul>
                    {feed.data?.map((item) => (
                        <li key={item.id} className="border-b border-line last:border-b-0">
                            <Link
                                href={`/projects?id=${item.project_id}`}
                                className="group relative flex items-center gap-3 px-5 py-3.5 transition-colors duration-150 hover:bg-foreground/[0.03]"
                            >
                                <Corners reveal className="border-foreground dark:border-primary" />
                                <Avatar alt={item.producer.username} name={item.producer.username} className="size-9 shrink-0" />
                                <p className="min-w-0 flex-1 truncate text-sm">
                                    <strong>{item.producer.username}</strong> <span className="text-foreground-muted">published</span>{" "}
                                    <strong>{item.project_name}</strong>
                                </p>
                                <time
                                    dateTime={item.created_at}
                                    title={formatDateTime(item.created_at)}
                                    className="shrink-0 text-xs text-foreground-muted tabular-nums"
                                >
                                    {formatTimeAgo(item.created_at)}
                                </time>
                            </Link>
                        </li>
                    ))}
                </ul>
            </Panel>

            <Panel
                title="What's new"
                aside="Updates from the StemHub team"
                status={changelog}
                isEmpty={changelog.data?.length === 0}
                empty="No update posted yet."
            >
                <ol>
                    {changelog.data?.slice(0, 4).map((update) => (
                        <li key={update.id} className="flex flex-col gap-2 border-b border-line px-5 py-4 last:border-b-0">
                            <div className="flex items-center gap-2">
                                <Badge tone="inverse">{update.version_string}</Badge>
                                <time dateTime={update.created_at} className="text-xs text-foreground-muted">
                                    {formatTimeAgo(update.created_at)}
                                </time>
                            </div>
                            <p className="font-bold">{update.title}</p>
                            <p className="text-sm text-foreground-muted">{update.description}</p>
                        </li>
                    ))}
                </ol>
            </Panel>
        </div>
    );
}
