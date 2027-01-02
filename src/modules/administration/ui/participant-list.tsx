import { UserCheck, UserX } from "lucide-react";
import { ListSearch, Pager } from "@/components/ui/list-controls";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedLinks } from "@/components/ui/segmented-links";
import { parseListQuery } from "@/lib/list-query";
import { listParticipantsForAdmin } from "@/modules/people/application/people.queries";
import { PersonCardGrid } from "@/modules/people/ui/person-card-grid";
import { ParticipantAdminPanel } from "./participant-admin-panel";

const PATHS = { active: "/admin/participants", suspended: "/admin/participants/suspended" } as const;
const TABS = [
  { value: "active", label: "Aktif", href: PATHS.active, icon: <UserCheck /> },
  { value: "suspended", label: "Askıda", href: PATHS.suspended, icon: <UserX /> },
] as const;

interface ParticipantListProps {
  tab: keyof typeof PATHS;
  searchParams: { q?: string | string[]; page?: string | string[] };
}

/** The two admin participant lists: active accounts and suspended ones (where a person's data can be erased). */
export async function ParticipantList({ tab, searchParams }: ParticipantListProps) {
  const active = tab === "active";
  const pathname = PATHS[tab];
  const query = parseListQuery(searchParams);
  const { items, total, page, pageCount } = await listParticipantsForAdmin(query, { active });
  const count = query.q ? `"${query.q}" için ${total} katılımcı bulundu.` : active ? `${total} aktif katılımcı.` : `${total} askıdaki katılımcı.`;
  const hint = active
    ? "Karta tıklayarak katılımcının profiline girdiği tüm bilgileri görebilir, rozet verebilir, şifresini sıfırlayabilir ve mesaj gönderebilirsin. Ekipleri Ekipler sayfasından yönetirsin."
    : "Askıdaki hesaplar giriş yapamaz. Karttan hesabı yeniden etkinleştirebilir ya da kişinin talebi üzerine verisini silebilirsin.";

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Katılımcılar" description={`${count} ${hint}`} actions={<SegmentedLinks label="Hesap durumu" value={tab} options={TABS} />} />
      <ListSearch pathname={pathname} q={query.q} label="Katılımcı ara" placeholder="Ad, soyad, e-posta ya da okul" />
      <PersonCardGrid
        people={items}
        canMessage={active}
        emptyTitle={query.q ? "Sonuç bulunamadı" : active ? "Henüz katılımcı yok" : "Askıda katılımcı yok"}
        emptyDescription={
          query.q ? `"${query.q}" ile eşleşen katılımcı yok.` : active ? "Kullanıcılar sayfasından tek tek ya da CSV ile katılımcı ekleyebilirsin." : "Askıya alınan katılımcılar burada listelenir."
        }
        details={Object.fromEntries(
          items.map((p) => [p.id, <ParticipantAdminPanel key={p.id} userId={p.id} name={p.name} surname={p.surname} email={p.email} badgeCodes={p.badgeCodes} isActive={active} />]),
        )}
      />
      <Pager pathname={pathname} query={{ ...query, page }} pageCount={pageCount} />
    </div>
  );
}
