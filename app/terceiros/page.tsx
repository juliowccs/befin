import { ThirdPartyList } from "@/components/third-parties/third-party-list";

export default function TerceirosPage() {
  return (
    <div className="flex flex-col gap-6">
      <header className="space-y-1">
        <h1 className="font-display text-2xl font-bold tracking-tight text-primary sm:text-3xl">
          Terceiros
        </h1>
        <p className="text-sm text-text-secondary sm:text-base">
          Acompanhe compras feitas para outras pessoas separadas das suas
          caixinhas.
        </p>
      </header>

      <ThirdPartyList />
    </div>
  );
}
