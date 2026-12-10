import Link from "next/link";
import { ArrowLeft, House } from "@phosphor-icons/react/dist/ssr";
import { BefinMascot } from "@/components/brand/befin-mascot";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[75dvh] w-full max-w-lg items-center justify-center px-4 py-12">
      <Card className="w-full border-border-subtle bg-surface">
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <BefinMascot
            pose="detective"
            mood="curious"
            size="xl"
            decorative={false}
            label="Mascote gato do befin procurando a página com uma lupa"
          />
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-primary">
              Ops, não encontramos essa página.
            </h1>
            <p className="text-sm leading-relaxed text-text-secondary">
              Talvez a caixinha tenha mudado de lugar ou o endereço não exista.
            </p>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2.5">
            <Link href="/inicio">
              <Button>
                <House size={16} weight="duotone" />
                Ir para o Início
              </Button>
            </Link>
            <Link href="/">
              <Button variant="outline">
                <ArrowLeft size={16} weight="bold" />
                Voltar à página inicial
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
