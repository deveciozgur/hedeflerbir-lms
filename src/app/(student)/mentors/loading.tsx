import { PersonGridSkeleton } from "@/components/layout/page-skeleton";

/** Same anatomy as the mentor person cards (`PersonCardGrid`). */
export default function MentorsLoading() {
  return <PersonGridSkeleton label="Mentorlar yükleniyor" />;
}
