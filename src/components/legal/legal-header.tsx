import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { BefinMark, BefinWordmark } from "@/components/brand/befin-logo";

export function LegalHeader() {
  return (
    <div className="flex items-center justify-between">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-xs font-semibold text-text-secondary hover:text-primary"
      >
        <ArrowLeft size={14} weight="bold" />
        Voltar ao início
      </Link>
      <Link href="/" className="flex items-center gap-2">
        <BefinMark />
        <BefinWordmark />
      </Link>
    </div>
  );
}
