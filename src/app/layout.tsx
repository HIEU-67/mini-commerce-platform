import type { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import { getCurrentSessionUser } from "@/lib/services/auth.service";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mini-Commerce Order & Inventory Platform",
  description: "ACID Order & Multi-Step Inventory Flow Platform",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let initialUser = null;
  try {
    initialUser = await getCurrentSessionUser();
  } catch {
    initialUser = null;
  }

  return (
    <html lang="vi">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <Navbar initialUser={initialUser} />
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
