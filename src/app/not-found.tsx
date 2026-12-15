import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default function NotFound() {
  return (
    <div className="bg-glow flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <Logo />
      <h1 className="text-4xl font-bold">404</h1>
      <p className="text-muted">This page doesn&apos;t exist.</p>
      <Link href="/" className="text-sm underline">
        Back to home
      </Link>
    </div>
  );
}
