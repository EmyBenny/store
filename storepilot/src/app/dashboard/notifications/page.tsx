import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/modules/tenants/actions";
import { getUserNotifications } from "@/modules/tenants/service";

export default async function NotificationsPage() {
  const { data: items, error } = await getUserNotifications(50);
  const unreadCount = items.filter((n) => !n.read_at).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Account and workspace events stored securely in your notification inbox.
          </p>
        </div>

        {unreadCount > 0 ? (
          <form action={markAllNotificationsReadAction}>
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <CheckCheck className="h-4 w-4 text-slate-500" />
              Mark all as read
            </button>
          </form>
        ) : null}
      </div>

      {error ? (
        <Alert tone="error">{error}</Alert>
      ) : items.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Bell className="mx-auto h-6 w-6 text-slate-400" />
          <p className="mt-3 text-sm font-medium text-slate-900">You&apos;re all caught up</p>
          <p className="mt-1 text-xs text-slate-500">
            Workspace updates, invitations, and role changes will appear here.
          </p>
        </section>
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {items.map((item) => {
            const isUnread = !item.read_at;
            return (
              <li
                key={item.id}
                className={`flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center ${
                  isUnread ? "bg-blue-50/40" : "bg-white"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    {isUnread ? (
                      <span className="text-[11px] font-medium text-blue-700">New</span>
                    ) : null}
                  </div>
                  {item.body ? (
                    <p className="mt-1 text-sm text-slate-600">{item.body}</p>
                  ) : null}
                  <p className="mt-1.5 text-xs text-slate-400 tabular-nums">
                    {new Date(item.created_at).toLocaleString("en-NG", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {item.action_url && item.action_url.startsWith("/") ? (
                    <Link
                      href={item.action_url}
                      className="inline-flex h-8 items-center rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Open
                    </Link>
                  ) : null}
                  {isUnread ? (
                    <form action={markNotificationReadAction}>
                      <input type="hidden" name="notificationId" value={item.id} />
                      <button
                        type="submit"
                        className="inline-flex h-8 items-center rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        Mark read
                      </button>
                    </form>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
