import { PrismaClient } from '@prisma/client';

// Một PrismaClient dùng chung cho cả tiến trình
const prisma = new PrismaClient();

export default prisma;
