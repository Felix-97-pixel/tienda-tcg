"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppSelector } from "@/redux/store";

export default function SuperAdminGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, isAuthenticated } = useAppSelector((state) => state.adminAuthReducer);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const isSuperAdmin =
    isAuthenticated && (user?.role === "SUPERADMIN" || user?.sessionType === "SUPERADMIN");

  useEffect(() => {
    if (!isMounted) return;

    if (!isSuperAdmin) {
      router.push("/admin/login");
    }
  }, [isMounted, isSuperAdmin, router]);

  if (!isMounted || !isSuperAdmin) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#07090E]">
        <div className="h-16 w-16 animate-spin rounded-full border-4 border-solid border-red border-t-transparent shadow-lg shadow-red/20"></div>
      </div>
    );
  }

  return <>{children}</>;
}
