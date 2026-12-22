import { Link } from "wouter";
import { LogoMark } from "@/components/Logo";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-background p-4">
      <div className="bg-card border border-border rounded-3xl shadow-xl w-full max-w-sm p-8 text-center">
        <LogoMark className="w-16 h-16 mx-auto opacity-40 grayscale" />
        <p className="mt-4 text-sm font-bold uppercase tracking-widest text-muted-foreground">Erro 404</p>
        <h1 className="mt-1 text-2xl">Página não encontrada</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          O endereço que abriu não existe ou foi movido.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center w-full bg-primary text-primary-foreground rounded-xl py-3.5 font-bold shadow-lg shadow-primary/25 hover:shadow-primary/40 transition-all"
        >
          Voltar à pesagem
        </Link>
      </div>
    </div>
  );
}
