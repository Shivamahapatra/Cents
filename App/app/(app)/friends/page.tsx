import { notFound, redirect } from "next/navigation";
import { FriendsManager } from "@/components/FriendsManager";
import { getSession } from "@/lib/session";
import {
  OWNER_ACTION_COLUMNS,
  type AllowedUserDirectoryRow,
  type OwnerActionRow,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ManageFriendsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  // Re-verify authentication, AAL2, and DB is_owner directly on every request.
  const [{ data: userData }, { data: aalData }, { data: isOwnerDb }] = await Promise.all([
    session.supabase.auth.getUser(),
    session.supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    session.supabase.rpc("is_owner"),
  ]);

  if (
    session.isDemo ||
    !userData.user ||
    aalData?.currentLevel !== "aal2" ||
    isOwnerDb !== true
  ) {
    notFound();
  }

  const [usersRes, actionsRes] = await Promise.all([
    session.supabase.rpc("owner_list_allowed_users"),
    session.supabase
      .from("owner_actions")
      .select(OWNER_ACTION_COLUMNS)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const users = (usersRes.data ?? []) as AllowedUserDirectoryRow[];
  const actions = (actionsRes.data ?? []) as OwnerActionRow[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-on-surface tracking-tight">
          Manage Friends
        </h1>
        <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
          Owner-only access directory for inviting customers and resetting customer 2FA authenticators.
        </p>
      </div>

      <FriendsManager
        initialUsers={users}
        initialActions={actions}
        actorUserId={userData.user.id}
        nowIso={new Date().toISOString()}
      />
    </div>
  );
}
