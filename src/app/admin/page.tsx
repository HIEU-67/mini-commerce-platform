import Link from "next/link";
import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { ShieldAlert, ShoppingBag, LogIn } from "lucide-react";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { getCurrentSessionUser } from "@/lib/services/auth.service";

export default async function AdminPage() {
  const user = await getCurrentSessionUser();

  if (!user) {
    redirect("/login?next=/admin&reason=auth_required");
  }

  if (user.role !== UserRole.ADMIN) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-700">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-slate-900">
          Không có quyền truy cập trang Quản trị
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Tài khoản hiện tại (<strong>{user.email}</strong>) đang có vai trò{" "}
          <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-emerald-800">
            {user.role}
          </span>
          . Chỉ tài khoản <strong>ADMIN</strong> mới được phép quản lý đơn hàng và tồn kho.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/login?next=/admin&reason=auth_required"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <LogIn className="h-4 w-4" />
            Đăng nhập tài khoản ADMIN
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ShoppingBag className="h-4 w-4" />
            Quay về Cửa hàng
          </Link>
        </div>
      </div>
    );
  }

  return <AdminDashboard />;
}
