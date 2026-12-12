import type { Metadata } from "next";
import { ListSearch, Pager } from "@/components/ui/list-controls";
import { PageHeader } from "@/components/ui/page-header";
import { parseListQuery } from "@/lib/list-query";
import { fullName } from "@/lib/utils";
import { getViewer } from "@/modules/identity/application/viewer.queries";
import { listParticipantsForAdmin } from "@/modules/people/application/people.queries";
import { ParticipantAdminPanel } from "@/modules/administration/ui/participant-admin-panel";
import { PersonCardGrid } from "@/modules/people/ui/person-card-grid";

export const metadata: Metadata = { title: "Katılımcılar" };

const PATH = "/admin/participants";

export default async function AdminParticipantsPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; page?: string | string[] }> }) {
  await getViewer("ADMIN");
  const query = parseListQuery(await searchParams);
  const result = await listParticipantsForAdmin(query);
  const participants = result.items;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Katılımcılar"
        description={`${query.q ? `"${query.q}" için ${result.total} katılımcı bulundu.` : `${result.total} aktif katılımcı.`} Karta tıklayarak katılımcının profiline girdiği tüm bilgileri görebilir, rozet verebilir, şifresini sıfırlayabilir ve mesaj gönderebilirsin. Ekipleri Ekipler sayfasından yönetirsin.`}
      />
      <ListSearch pathname={PATH} q={query.q} label="Katılımcı ara" placeholder="Ad, soyad, e-posta ya da okul" />
      <PersonCardGrid
        people={participants}
        canMessage
        emptyTitle={query.q ? "Sonuç bulunamadı" : "Henüz katılımcı yok"}
        emptyDescription={query.q ? `"${query.q}" ile eşleşen katılımcı yok.` : "Kullanıcılar sayfasından tek tek ya da CSV ile katılımcı ekleyebilirsin."}
        details={Object.fromEntries(participants.map((p) => [p.id, <ParticipantAdminPanel key={p.id} userId={p.id} userName={fullName(p)} email={p.email} badgeCodes={p.badgeCodes} />]))}
      />
      <Pager pathname={PATH} query={{ ...query, page: result.page }} pageCount={result.pageCount} />
    </div>
  );
}
