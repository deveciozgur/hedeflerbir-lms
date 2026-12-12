import type { Metadata } from "next";
import { ListSearch, Pager } from "@/components/ui/list-controls";
import { PageHeader } from "@/components/ui/page-header";
import { parseListQuery } from "@/lib/list-query";
import { getViewer } from "@/modules/identity/application/viewer.queries";
import { searchParticipants } from "@/modules/people/application/people.queries";
import { PersonCardGrid } from "@/modules/people/ui/person-card-grid";

export const metadata: Metadata = { title: "Katılımcılar" };

const PATH = "/instructor/students";

export default async function InstructorStudentsPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; page?: string | string[] }> }) {
  await getViewer("INSTRUCTOR");
  const query = parseListQuery(await searchParams);
  const result = await searchParticipants(query);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Katılımcılar"
        description={
          query.q
            ? `"${query.q}" için ${result.total} katılımcı bulundu. Bir karta tıklayarak okul, bölüm ve hakkında bilgisini görebilir, mesaj gönderebilirsin.`
            : `Programdaki ${result.total} katılımcı. Bir karta tıklayarak okul, bölüm ve hakkında bilgisini görebilir, mesaj gönderebilirsin.`
        }
      />
      <ListSearch pathname={PATH} q={query.q} label="Katılımcı ara" placeholder="Ad, soyad ya da okul" />
      <PersonCardGrid
        people={result.items}
        canMessage
        emptyTitle={query.q ? "Sonuç bulunamadı" : "Henüz katılımcı yok"}
        emptyDescription={query.q ? `"${query.q}" ile eşleşen katılımcı yok.` : "Programa katılımcı eklendiğinde burada görünecek."}
      />
      <Pager pathname={PATH} query={{ ...query, page: result.page }} pageCount={result.pageCount} />
    </div>
  );
}
