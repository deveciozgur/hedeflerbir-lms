-- When an admin erased the person behind this account (KVKK request); the row stays for anonymous counts.
ALTER TABLE "User" ADD COLUMN     "erasedAt" TIMESTAMP(3);
