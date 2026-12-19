-- CreateTable
CREATE TABLE "ContractOccupant" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "contractId" INTEGER NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT,
    "identityCard" TEXT,
    CONSTRAINT "ContractOccupant_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "NotificationRead" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "notificationId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "readAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NotificationRead_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "Notification" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "NotificationRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Setting" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "electricityRate" REAL NOT NULL DEFAULT 3500,
    "waterRate" REAL NOT NULL DEFAULT 25000,
    "internetRate" REAL NOT NULL DEFAULT 100000,
    "trashRate" REAL NOT NULL DEFAULT 30000,
    "bankId" TEXT NOT NULL DEFAULT '',
    "bankName" TEXT NOT NULL DEFAULT '',
    "bankAccountNo" TEXT NOT NULL DEFAULT '',
    "bankAccountName" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "amount" REAL NOT NULL,
    "spentAt" DATETIME NOT NULL,
    "roomId" INTEGER,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Expense_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Contract" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "roomId" INTEGER NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "startDate" DATETIME NOT NULL,
    "endDate" DATETIME NOT NULL,
    "depositAmount" REAL NOT NULL,
    "monthlyRent" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "terminatedAt" DATETIME,
    "damageFee" REAL NOT NULL DEFAULT 0,
    "depositRefund" REAL,
    "settlementNote" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Contract_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Contract_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Contract" ("createdAt", "depositAmount", "endDate", "id", "monthlyRent", "roomId", "startDate", "status", "tenantId") SELECT "createdAt", "depositAmount", "endDate", "id", "monthlyRent", "roomId", "startDate", "status", "tenantId" FROM "Contract";
DROP TABLE "Contract";
ALTER TABLE "new_Contract" RENAME TO "Contract";
CREATE INDEX "Contract_roomId_status_idx" ON "Contract"("roomId", "status");
CREATE INDEX "Contract_tenantId_idx" ON "Contract"("tenantId");
CREATE TABLE "new_UtilityReading" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "roomId" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "electricityOld" REAL NOT NULL,
    "electricityNew" REAL NOT NULL,
    "waterOld" REAL NOT NULL,
    "waterNew" REAL NOT NULL,
    "meterReplaced" BOOLEAN NOT NULL DEFAULT false,
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UtilityReading_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_UtilityReading" ("electricityNew", "electricityOld", "id", "month", "recordedAt", "roomId", "waterNew", "waterOld", "year") SELECT "electricityNew", "electricityOld", "id", "month", "recordedAt", "roomId", "waterNew", "waterOld", "year" FROM "UtilityReading";
DROP TABLE "UtilityReading";
ALTER TABLE "new_UtilityReading" RENAME TO "UtilityReading";
CREATE UNIQUE INDEX "UtilityReading_roomId_month_year_key" ON "UtilityReading"("roomId", "month", "year");
CREATE TABLE "new_Invoice" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "contractId" INTEGER NOT NULL,
    "roomId" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "roomCharge" REAL NOT NULL,
    "electricityUsage" REAL NOT NULL DEFAULT 0,
    "waterUsage" REAL NOT NULL DEFAULT 0,
    "electricityRate" REAL NOT NULL DEFAULT 0,
    "waterRate" REAL NOT NULL DEFAULT 0,
    "electricityCharge" REAL NOT NULL,
    "waterCharge" REAL NOT NULL,
    "internetCharge" REAL NOT NULL DEFAULT 0,
    "trashCharge" REAL NOT NULL DEFAULT 0,
    "otherCharge" REAL NOT NULL DEFAULT 0,
    "totalAmount" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'UNPAID',
    "dueDate" DATETIME NOT NULL,
    "paidAt" DATETIME,
    "paymentMethod" TEXT,
    "paymentProofUrl" TEXT,
    "rejectReason" TEXT,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Invoice_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Invoice_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Invoice" ("contractId", "createdAt", "dueDate", "electricityCharge", "id", "internetCharge", "month", "otherCharge", "paidAt", "paymentMethod", "paymentProofUrl", "roomCharge", "roomId", "status", "totalAmount", "trashCharge", "waterCharge", "year") SELECT "contractId", "createdAt", "dueDate", "electricityCharge", "id", "internetCharge", "month", "otherCharge", "paidAt", "paymentMethod", "paymentProofUrl", "roomCharge", "roomId", "status", "totalAmount", "trashCharge", "waterCharge", "year" FROM "Invoice";
DROP TABLE "Invoice";
ALTER TABLE "new_Invoice" RENAME TO "Invoice";
CREATE INDEX "Invoice_status_dueDate_idx" ON "Invoice"("status", "dueDate");
CREATE UNIQUE INDEX "Invoice_contractId_month_year_key" ON "Invoice"("contractId", "month", "year");
CREATE TABLE "new_Notification" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "senderId" INTEGER NOT NULL,
    "receiverId" INTEGER,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'ANNOUNCEMENT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Notification_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Notification_receiverId_fkey" FOREIGN KEY ("receiverId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Notification" ("content", "createdAt", "id", "receiverId", "senderId", "title", "type") SELECT "content", "createdAt", "id", "receiverId", "senderId", "title", "type" FROM "Notification";
DROP TABLE "Notification";
ALTER TABLE "new_Notification" RENAME TO "Notification";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "ContractOccupant_contractId_idx" ON "ContractOccupant"("contractId");

-- CreateIndex
CREATE INDEX "NotificationRead_userId_idx" ON "NotificationRead"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationRead_notificationId_userId_key" ON "NotificationRead"("notificationId", "userId");

-- CreateIndex
CREATE INDEX "Expense_spentAt_idx" ON "Expense"("spentAt");

