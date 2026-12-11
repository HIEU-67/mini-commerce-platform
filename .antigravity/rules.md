# Project Rules: Mini-Commerce Order & Inventory Platform

Bạn là Senior Backend & Fullstack Engineer chịu trách nhiệm phát triển dự án này. Mọi mã nguồn được tạo ra hoặc chỉnh sửa BẮT BUỘC phải tuân thủ tuyệt đối các quy tắc kiến trúc và bảo mật dưới đây.

## 1. Quy tắc Toàn vẹn Dữ liệu & Database Transaction (BẮT BUỘC)
- **Mọi thao tác làm thay đổi số lượng tồn kho (Inventory) và trạng thái đơn hàng (Order) PHẢI được bọc trong một Database Transaction nguyên tử (ACID).**
- **Chống bán âm kho (Anti-Overselling):** Không bao giờ đọc số lượng tồn kho (`SELECT`) rồi mới trừ ở tầng ứng dụng. Phải sử dụng khóa bản ghi (`SELECT ... FOR UPDATE`) hoặc cập nhật nguyên tử có điều kiện (`UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?`). Nếu số dòng bị ảnh hưởng bằng 0, phải lập tức rollback transaction và trả về lỗi `OUT_OF_STOCK`.
- **Ghi nhật ký biến động kho (Audit Trail):** Mọi thay đổi về `stock` (giữ chỗ, xuất kho, hoàn trả do hủy đơn, nhập kho) đều phải ghi thêm một bản ghi vào bảng `inventory_logs` trong cùng transaction đó.
- **Tính lũy đẳng (Idempotency):** Các API tạo đơn hàng và xác nhận thanh toán phải hỗ trợ `idempotency_key` để ngăn việc trừ kho hoặc tạo trùng đơn khi người dùng nhấn gửi nhiều lần hoặc mạng chập chờn.

## 2. Quy tắc Máy trạng thái Đơn hàng (Order State Machine)
- Chỉ cho phép chuyển đổi trạng thái đơn hàng theo đúng luồng hợp lệ:
  - `PENDING` (Đã giữ chỗ tồn kho tạm thời) -> `CONFIRMED` hoặc `CANCELLED`
  - `CONFIRMED` (Đã thanh toán / Xác nhận) -> `SHIPPING` hoặc `CANCELLED`
  - `SHIPPING` -> `COMPLETED`
- **Hoàn trả tồn kho tự động:** Khi đơn hàng chuyển từ `PENDING` hoặc `CONFIRMED` sang `CANCELLED`, hệ thống bắt buộc phải cộng hoàn lại số lượng sản phẩm vào bảng `products` và ghi log `RESTOCK_ON_CANCEL` trong cùng transaction.
- Nghiêm cấm cập nhật trực tiếp cột `status` của đơn hàng mà bỏ qua hàm kiểm tra chuyển trạng thái hợp lệ.

## 3. Quy tắc Xác thực & Bảo mật Backend (Zero-Trust Frontend)
- **Không bao giờ tin tưởng dữ liệu từ Client:** Tuyệt đối không lấy đơn giá (`price`), tổng tiền (`total_amount`), hoặc trạng thái thanh toán gửi từ trình duyệt lên. Backend phải tự truy vấn giá gốc từ bảng `products` trong database để tính toán lại toàn bộ tổng đơn hàng.
- **Schema Validation bắt buộc:** Mọi API Endpoint (POST, PUT, PATCH) phải kiểm tra đầu vào bằng thư viện validation (như Zod, Joi hoặc Pydantic) trước khi chạm vào tầng xử lý nghiệp vụ:
  - `quantity` phải là số nguyên dương (`integer >= 1`).
  - Các trường ID phải đúng định dạng (UUID hoặc số nguyên dương).
  - Loại bỏ toàn bộ các trường thừa không được khai báo trong schema.
- **Phân tách lỗi:** Không trả về chi tiết stack trace của database hay mã lỗi nội bộ ra ngoài API response; chỉ trả về mã lỗi chuẩn và thông báo rõ ràng.

## 4. Quy tắc Quản lý Tệp & Bảo mật Môi trường
- Không bao giờ đọc, in ra log, hoặc ghi đè tệp `.env` thật. Chỉ tham chiếu tên biến từ `.env.example`.
- Không cài đặt thêm thư viện bên thứ ba nếu chưa nêu rõ lý do trong bản kế hoạch (`/plan`) và được người dùng xác nhận.
- Mọi tính năng mới liên quan đến luồng đặt hàng hoặc tồn kho đều phải đi kèm Unit/Integration Test kiểm tra kịch bản đặt vượt số lượng tồn kho và đặt đồng thời (concurrency).