import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { expired } = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <LoginForm expired={expired === "1"} />
    </main>
  );
}
