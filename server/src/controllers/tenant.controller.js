import bcrypt from 'bcryptjs';
import prisma from '../prisma.js';
import { LIVE_CONTRACT_STATUSES, OUTSTANDING_INVOICE_STATUSES } from '../lib/constants.js';
import { conflict, notFound } from '../lib/errors.js';
import { foldText } from '../lib/text.js';
import { presentInvoice } from '../services/invoices.js';
import { syncStatuses } from '../services/statuses.js';

const BCRYPT_ROUNDS = 10;
const tenantFields = { id: true, email: true, fullName: true, phone: true, identityCard: true, avatarUrl: true, createdAt: true };

const sum = (list) => list.reduce((total, item) => total + item.totalAmount, 0);

async function findTenant(id) {
  const tenant = await prisma.user.findFirst({ where: { id, role: 'TENANT' }, select: tenantFields });
  if (!tenant) throw notFound('Không tìm thấy khách thuê.');
  return tenant;
}

async function assertEmailFree(email, exceptId) {
  const taken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (taken && taken.id !== exceptId) throw conflict('Email này đã được sử dụng. Vui lòng chọn email khác.');
}

// Danh sách khách thuê kèm hợp đồng đang ở và số nợ, để chủ trọ chọn khi lập hợp đồng.
export const getTenants = async (req, res) => {
  await syncStatuses();
  const query = foldText(req.valid.query.q);

  const tenants = await prisma.user.findMany({
    where: { role: 'TENANT' },
    select: {
      ...tenantFields,
      contracts: {
        where: { status: { in: LIVE_CONTRACT_STATUSES } },
        select: { id: true, status: true, startDate: true, endDate: true, room: { select: { id: true, roomCode: true } } },
      },
    },
    orderBy: { fullName: 'asc' },
  });

  const debts = await prisma.invoice.findMany({
    where: { status: { in: OUTSTANDING_INVOICE_STATUSES } },
    select: { totalAmount: true, contract: { select: { tenantId: true } } },
  });
  const debtByTenant = new Map();
  for (const invoice of debts) {
    const key = invoice.contract.tenantId;
    debtByTenant.set(key, (debtByTenant.get(key) || 0) + invoice.totalAmount);
  }

  // Tìm không phân biệt dấu và hoa thường, theo tên, email, số điện thoại, CCCD, mã phòng đang ở
  const matches = (tenant) =>
    !query ||
    [tenant.fullName, tenant.email, tenant.phone, tenant.identityCard, ...tenant.contracts.map((c) => c.room.roomCode)].some((field) =>
      foldText(field).includes(query)
    );

  return res.json(
    tenants.filter(matches).map(({ contracts, ...tenant }) => ({
      ...tenant,
      activeContracts: contracts.map((c) => ({
        id: c.id,
        status: c.status,
        startDate: c.startDate,
        endDate: c.endDate,
        roomId: c.room.id,
        roomCode: c.room.roomCode,
      })),
      outstandingDebt: debtByTenant.get(tenant.id) || 0,
    }))
  );
};

export const getTenantById = async (req, res) => {
  await syncStatuses();
  const { id } = req.valid.params;
  const tenant = await findTenant(id);

  const [contracts, invoices] = await Promise.all([
    prisma.contract.findMany({
      where: { tenantId: id },
      orderBy: { startDate: 'desc' },
      include: { room: true, occupants: true },
    }),
    prisma.invoice.findMany({
      where: { contract: { tenantId: id } },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
      include: { room: { select: { roomCode: true } } },
    }),
  ]);

  return res.json({
    ...tenant,
    contracts,
    invoices: invoices.map(presentInvoice),
    outstandingDebt: sum(invoices.filter((i) => OUTSTANDING_INVOICE_STATUSES.includes(i.status))),
  });
};

export const createTenant = async (req, res) => {
  const { fullName, email, password, phone, identityCard } = req.valid.body;
  await assertEmailFree(email);
  const tenant = await prisma.user.create({
    data: {
      fullName,
      email,
      password: await bcrypt.hash(password, BCRYPT_ROUNDS),
      phone: phone ?? null,
      identityCard: identityCard ?? null,
      role: 'TENANT',
      avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(fullName)}`,
    },
    select: tenantFields,
  });
  return res.status(201).json({ message: 'Đã tạo tài khoản khách thuê.', tenant });
};

export const updateTenant = async (req, res) => {
  const { id } = req.valid.params;
  const data = req.valid.body;
  await findTenant(id);
  if (data.email) await assertEmailFree(data.email, id);
  const tenant = await prisma.user.update({
    where: { id },
    data: Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)),
    select: tenantFields,
  });
  return res.json({ message: 'Đã cập nhật thông tin khách thuê.', tenant });
};

export const resetTenantPassword = async (req, res) => {
  const { id } = req.valid.params;
  await findTenant(id);
  await prisma.user.update({
    where: { id },
    data: { password: await bcrypt.hash(req.valid.body.password, BCRYPT_ROUNDS) },
  });
  return res.json({ message: 'Đã đặt lại mật khẩu cho khách thuê.' });
};
