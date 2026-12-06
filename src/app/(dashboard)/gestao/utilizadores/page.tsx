import { UsersAdminPage } from "@/components/pro/users-admin-page"
import { DirectIssuePermissions } from "@/components/direct/direct-issue-actions"
import { boIdentity } from "@/lib/bo-access"
import { listDirectIssuePermissions } from "@/lib/direct-issue"
import { getBoI18n } from "@/i18n/bo-server"

export default async function UtilizadoresPage() {
  const { t } = await getBoI18n()
  /* EMD-01 · a permissão "Emissão direta": só o Admin WeeFly a liga, e só às
     contas da WeeFly Global. Numa base sem a 0048 a lista vem vazia e o quadro
     não aparece. */
  const identity = await boIdentity()
  const master = identity?.profile?.manageUsers === "all" && identity.profile.crossPartner
  const directUsers = master ? await listDirectIssuePermissions() : []
  return (
    <>
      <UsersAdminPage title={t("bo.pro.users.title")} subtitle={t("bo.pro.users.subtitle")} />
      {directUsers.length > 0 && (
        <div className="max-w-6xl mx-auto mt-8">
          <DirectIssuePermissions users={directUsers} />
        </div>
      )}
    </>
  )
}
