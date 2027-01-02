"use client";

import { useState, useTransition } from "react";
import { Download, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { erasePersonDataAction } from "../application/person-data.actions";
import { confirmsName } from "../domain/person-data";

interface PersonDataControlsProps {
  userId: string;
  name: string;
  surname: string;
  /** Erasing is offered only for a suspended account. */
  isActive: boolean;
}

/** KVKK requests for one participant: hand over their data as a ZIP, or erase it for good. */
export function PersonDataControls({ userId, name, surname, isActive }: PersonDataControlsProps) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
      <div>
        <p className="text-sm font-medium">Kişisel veriler</p>
        <p className="text-xs text-muted-foreground">
          {isActive ? "Silme talebi gelirse önce hesabı askıya al; silme düğmesi Askıda sekmesinde çıkar." : "Kişinin KVKK talebi için. Silmeden önce verisini indirmeyi düşün."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm">
          <a href={`/api/admin/participants/${userId}/data`} download>
            <Download aria-hidden /> Verisini indir
          </a>
        </Button>
        {isActive ? null : <EraseDialog userId={userId} name={name} surname={surname} />}
      </div>
    </div>
  );
}

function EraseDialog({ userId, name, surname }: Omit<PersonDataControlsProps, "isActive">) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, startTransition] = useTransition();
  const fullName = `${name} ${surname}`;
  const confirmed = confirmsName(typed, { name, surname });
  const inputId = `erase-${userId}`;

  const erase = () =>
    startTransition(async () => {
      const result = await erasePersonDataAction(userId, typed);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.data.filesFailed > 0) toast.warning("Kişinin verisi silindi, bazı dosyalar silinemedi", { description: `${result.data.filesFailed} dosya sunucuda kaldı; kayıtlar çalışma günlüğünde.` });
      else toast.success("Kişinin verisi silindi");
      setOpen(false);
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setTyped("");
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="text-destructive">
          <Trash2 aria-hidden /> Verisini sil
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{fullName} için veriler silinsin mi?</DialogTitle>
          <DialogDescription>Bu işlem geri alınamaz ve hesap bir daha açılamaz.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (confirmed) erase();
          }}
        >
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
            <li>Ad, e-posta, profil, fotoğraf, ödev dosyaları, rozetler ve sertifikalar silinir.</li>
            <li>Yazdığı mesajların ve destek taleplerinin içeriği silinir.</li>
            <li>Yoklama, puan ve seans katılımı &quot;Silinmiş katılımcı&quot; adıyla kalır.</li>
            <li>Haftalık yedeklerde yaklaşık 8 hafta daha bulunur.</li>
          </ul>
          <FormField id={inputId} label={`Onaylamak için kişinin adını yaz: ${fullName}`}>
            <Input id={inputId} value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" />
          </FormField>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>
                Vazgeç
              </Button>
            </DialogClose>
            <Button type="submit" variant="destructive" disabled={!confirmed || pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Verisini kalıcı olarak sil
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
