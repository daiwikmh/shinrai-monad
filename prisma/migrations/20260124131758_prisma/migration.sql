/*
  Warnings:

  - Added the required column `updatedAt` to the `messageStore` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updatedAt` to the `sessionStore` table without a default value. This is not possible if the table is not empty.

*/
-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NodeType" ADD VALUE 'CLIENT_AGENT_NODE';
ALTER TYPE "NodeType" ADD VALUE 'SERVICE_AGENT_NODE';

-- AlterTable
ALTER TABLE "messageStore" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL,
ALTER COLUMN "userId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "sessionStore" ADD COLUMN     "clientWorkflowId" TEXT,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "paymentAmount" DOUBLE PRECISION,
ADD COLUMN     "paymentRequired" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "paymentSignature" TEXT,
ADD COLUMN     "paymentStatus" TEXT,
ADD COLUMN     "serviceWorkflowId" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;
