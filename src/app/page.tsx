export default function HomePage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="text-2xl font-bold text-slate-900">
        Mini-Commerce Order &amp; Inventory Platform (Phase 1 Core)
      </h1>
      <p className="mt-3 text-sm text-slate-600">
        Tầng Database, State Machine, Transaction Services và API Routes lõi đã sẵn sàng.
        Giao diện Đặt hàng 3 bước và Admin Dashboard sẽ được triển khai ở Giai đoạn 2.
      </p>
      <ul className="mt-6 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
        <li>
          <code>GET /api/health</code> — Kiểm tra kết nối PostgreSQL
        </li>
        <li>
          <code>GET /api/products</code> — Danh sách sản phẩm &amp; tồn kho thực tế
        </li>
        <li>
          <code>POST /api/orders</code> — Tạo đơn giữ chỗ (PENDING) có idempotency &amp; chống bán âm
        </li>
        <li>
          <code>POST /api/orders/:id/confirm</code> &amp; <code>/cancel</code> — Xác nhận thanh toán hoặc hủy hoàn kho
        </li>
        <li>
          <code>/api/admin/*</code> — Giao hàng, hoàn tất, nhả kho đơn quá hạn, nhập kho &amp; tra cứu inventory logs
        </li>
      </ul>
    </main>
  );
}
