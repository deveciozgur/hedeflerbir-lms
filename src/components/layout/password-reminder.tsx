"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { KeyRound, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { signOutAction } from "@/modules/identity/application/auth.actions";

/**
 * Users on a password someone else chose (admin reset, account creation, CSV import) must change it before
 * using the panel. This dialog can't be dismissed (no close button, Escape or outside click) on any page but the
 * profile page, where the password form lives; it goes away once a password change clears mustChangePassword.
 * A UI gate: the signed-in person is the account owner, so server actions stay available.
 * Mounted after hydration (Radix dialog).
 */
export function PasswordReminder({ profileHref }: { profileHref: string }) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const primaryRef = useRef<HTMLAnchorElement>(null);
  useEffect(() => setMounted(true), []);

  return (
    <Dialog open={mounted && pathname !== profileHref}>
      <DialogContent
        hideClose
        className="max-w-md"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          primaryRef.current?.focus();
        }}
      >
        <DialogHeader>
          <span className="mb-1 grid size-10 place-items-center rounded-full bg-amber/20 text-foreground" aria-hidden>
            <KeyRound className="size-5" />
          </span>
          <DialogTitle>Önce şifreni değiştir</DialogTitle>
          <DialogDescription>
            Hesabın sana verilen geçici bir şifreyle açıldı. Devam etmeden önce yalnızca senin bildiğin yeni bir şifre belirle.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => void signOutAction()}>
            <LogOut aria-hidden /> Çıkış yap
          </Button>
          <Button asChild>
            <Link ref={primaryRef} href={`${profileHref}#sifre`}>
              Şifremi Değiştir
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
