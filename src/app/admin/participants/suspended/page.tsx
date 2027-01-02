import type { Metadata } from "next";
import { getViewer } from "@/modules/identity/application/viewer.queries";
import { ParticipantList } from "@/modules/administration/ui/participant-list";

export const metadata: Metadata = { title: "Askıdaki katılımcılar" };

export default async function SuspendedParticipantsPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; page?: string | string[] }> }) {
  await getViewer("ADMIN");
  return <ParticipantList tab="suspended" searchParams={await searchParams} />;
}
