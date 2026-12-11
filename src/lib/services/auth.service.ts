import { Prisma, UserRole } from "@prisma/client";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { getServerSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors/app-error";
import type { LoginInput, RegisterInput } from "@/lib/validators/auth.schema";

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: Date;
}

const PUBLIC_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  createdAt: true,
} as const;

export async function registerCustomer(
  input: RegisterInput,
): Promise<PublicUser> {
  const passwordHash = hashPassword(input.password);

  try {
    return await prisma.user.create({
      data: {
        email: input.email,
        name: input.name,
        passwordHash,
        role: UserRole.CUSTOMER,
      },
      select: PUBLIC_USER_SELECT,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AppError(
        "EMAIL_ALREADY_EXISTS",
        409,
        "Email này đã được đăng ký.",
      );
    }
    throw error;
  }
}

export async function authenticateUser(
  input: LoginInput,
): Promise<PublicUser> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (!user || !verifyPassword(input.password, user.passwordHash)) {
    throw new AppError(
      "UNAUTHORIZED",
      401,
      "Email hoặc mật khẩu không chính xác.",
    );
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export async function getPublicUserById(
  userId: string,
): Promise<PublicUser | null> {
  return prisma.user.findUnique({
    where: { id: userId },
    select: PUBLIC_USER_SELECT,
  });
}

export async function getCurrentSessionUser(): Promise<PublicUser | null> {
  const session = await getServerSession();
  if (!session) return null;
  return getPublicUserById(session.sub);
}
