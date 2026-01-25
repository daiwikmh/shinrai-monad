-- CreateTable
CREATE TABLE "AgentRegistry" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "workflowname" TEXT NOT NULL,
    "agentDescription" TEXT NOT NULL,
    "agentServices" TEXT NOT NULL,

    CONSTRAINT "AgentRegistry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessionStore" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "sessionStore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messageStore" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "messages" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "messageStore_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sessionStore_sessionId_key" ON "sessionStore"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "messageStore_sessionId_key" ON "messageStore"("sessionId");
