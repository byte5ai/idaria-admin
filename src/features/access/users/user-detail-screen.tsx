"use client";

import { useTranslations } from "next-intl";

import {
  Button,
  ErrorBlock,
  Page,
  PageHeader,
  Pane,
  Skeleton,
} from "@/components/ui";
import { getAdminUser } from "@/lib/core/api";
import { useResource } from "@/lib/use-resource";

import { listAllAdminUsers } from "../../shared/admin-users";
import { useAdminPasswordPolicy } from "../../shared/use-password-policy";
import { userHref, USERS_PATH } from "../paths";
import { useSelf } from "../use-self";
import { UserEditor } from "./user-editor";
import { providerLabel } from "./user-text";
import { WeakPasswordsNotice } from "./weak-passwords-notice";

export function UserDetailScreen({ id }: { id: string }) {
  const t = useTranslations("users");
  const resource = useResource(() => getAdminUser(id), [id]);
  // #67 — all pages: the "last active admin" guard must count every account.
  const all = useResource(listAllAdminUsers);
  const { isSelf } = useSelf();
  const passwordPolicy = useAdminPasswordPolicy();
  const user = resource.data?.user;
  const activeCount = all.data?.filter(
    (entry) => entry.status === "active",
  ).length;

  return (
    <Page>
      <PageHeader
        title={user?.email ?? t("page.title")}
        breadcrumbs={[
          { label: t("page.section") },
          { label: t("page.title"), href: USERS_PATH },
          ...(user ? [{ label: user.email, href: userHref(id) }] : []),
        ]}
        description={
          user ? `${providerLabel(user.provider, t)} · ${user.id}` : undefined
        }
        actions={
          <Button variant="ghost" href={USERS_PATH}>
            {t("button.back")}
          </Button>
        }
      />
      {passwordPolicy?.mode === "relaxed" && (
        <WeakPasswordsNotice policy={passwordPolicy} />
      )}
      {resource.loading && !user && <Skeleton height={420} />}
      {resource.error != null && !user && (
        <ErrorBlock
          title={t("error.detail")}
          error={resource.error}
          onRetry={() => void resource.reload()}
          action={{ label: t("button.back"), href: USERS_PATH }}
        />
      )}
      {user && (
        <Pane pad={16} gap={12}>
          <UserEditor
            key={user.id}
            user={user}
            passwordPolicy={passwordPolicy}
            self={isSelf(user)}
            lastActive={activeCount === 1}
            onSaved={(next) => resource.mutate({ user: next })}
          />
        </Pane>
      )}
    </Page>
  );
}
