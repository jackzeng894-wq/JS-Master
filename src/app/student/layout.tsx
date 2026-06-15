"use client";

import { useAuthStore } from "@/stores/authStore";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Navbar } from "@/components/shared/Navbar";

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const user = useAuthStore((s) => s.user);
  const router = useRouter();

  useEffect(() => {
    if (!isLoggedIn || user?.role !== "student") {
      router.push("/login");
    }
  }, [isLoggedIn, user, router]);

  if (!isLoggedIn || user?.role !== "student") return null;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      {children}
    </div>
  );
}
