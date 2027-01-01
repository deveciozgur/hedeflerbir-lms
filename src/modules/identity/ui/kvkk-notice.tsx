"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn, focusRing } from "@/lib/utils";
import { KVKK_NOTICE } from "../domain/kvkk";
import { KvkkNoticeBody } from "./kvkk-notice-body";

export const KVKK_NOTICE_TITLE = "Kişisel Verilerin Korunması ve İşlenmesi Genel Aydınlatma Metni";

/** Link-styled trigger that opens the full notice; used inside the login form's checkbox label. */
export function KvkkDialogLink() {
  return (
    <Dialog>
      <DialogTrigger className={cn("rounded-sm font-medium text-foreground underline underline-offset-4 hover:text-brand-soft", focusRing)}>
        KVKK Aydınlatma Metni
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{KVKK_NOTICE_TITLE}</DialogTitle>
          <DialogDescription>HedeflerBir, 6698 sayılı KVKK kapsamında · Metin tarihi: {KVKK_NOTICE.label}</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[60dvh] flex-col gap-5 overflow-y-auto pr-1 text-sm leading-relaxed">
          <KvkkNoticeBody />
        </div>
      </DialogContent>
    </Dialog>
  );
}
