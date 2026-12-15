import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-glow flex min-h-dvh flex-col items-center px-4 py-10">
      <Logo className="mb-8" />
      <main className="w-full max-w-md animate-fade-in">{children}</main>
    </div>
  );
}
