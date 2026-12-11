import { InventoryChangeType, PrismaClient, UserRole } from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password";

const prisma = new PrismaClient();

const SEED_PRODUCTS = [
  {
    sku: "KEY-MECH-75",
    name: "Bàn phím cơ 75% Gasket Mount",
    description: "Switch linear pre-lubed, keycap PBT double-shot, kết nối 3 chế độ.",
    price: 1850000,
    stock: 15,
  },
  {
    sku: "MOUSE-WL-PRO",
    name: "Chuột không dây Ultra-Light 49g",
    description: "Cảm biến PAW3395, polling rate 4000Hz, pin 80 giờ.",
    price: 1290000,
    stock: 8,
  },
  {
    sku: "HUB-USBC-8IN1",
    name: "Hub USB-C 8-in-1 HDMI 4K60Hz",
    description: "Hỗ trợ sạc nhanh PD 100W, Gigabit LAN, khe thẻ SD/TF.",
    price: 790000,
    stock: 3,
  },
  {
    sku: "STAND-ALU-PRO",
    name: "Giá đỡ Laptop hợp kim nhôm CNC",
    description: "Điều chỉnh độ cao đa góc, tản nhiệt thoáng khí.",
    price: 450000,
    stock: 25,
  },
  {
    sku: "CABLE-COIL-01",
    name: "Dây cáp Aviator Custom Coiled",
    description: "Đầu nối kim loại GX16, bọc dù paracord chống nhiễu.",
    price: 320000,
    stock: 0,
  },
];

const SEED_USERS = [
  {
    email: "admin@minicommerce.local",
    name: "Quản trị viên Hệ thống",
    passwordPlain: "Admin@123456",
    role: UserRole.ADMIN,
  },
  {
    email: "customer@minicommerce.local",
    name: "Nguyễn Minh Khách",
    passwordPlain: "Customer@123456",
    role: UserRole.CUSTOMER,
  },
];

async function seedProducts() {
  for (const item of SEED_PRODUCTS) {
    const existing = await prisma.product.findUnique({
      where: { sku: item.sku },
    });

    if (existing) {
      await prisma.product.update({
        where: { id: existing.id },
        data: {
          name: item.name,
          description: item.description,
          price: item.price,
        },
      });
      continue;
    }

    await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          sku: item.sku,
          name: item.name,
          description: item.description,
          price: item.price,
          stock: item.stock,
          isActive: true,
        },
      });

      if (item.stock > 0) {
        await tx.inventoryLog.create({
          data: {
            productId: created.id,
            orderId: null,
            changeType: InventoryChangeType.IMPORT_STOCK,
            quantityChange: item.stock,
            stockBefore: 0,
            stockAfter: item.stock,
            note: "Initial seed stock",
          },
        });
      }
    });
  }
}

async function seedUsers() {
  for (const account of SEED_USERS) {
    await prisma.user.upsert({
      where: { email: account.email },
      update: {
        name: account.name,
        role: account.role,
        passwordHash: hashPassword(account.passwordPlain),
      },
      create: {
        email: account.email,
        name: account.name,
        role: account.role,
        passwordHash: hashPassword(account.passwordPlain),
      },
    });
  }
}

async function main() {
  await seedProducts();
  await seedUsers();
  console.log("Seed completed successfully (products + ADMIN & CUSTOMER accounts).");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
