/*
  Warnings:

  - A unique constraint covering the columns `[workflowId]` on the table `AgentRegistry` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "AgentRegistry_workflowId_key" ON "AgentRegistry"("workflowId");
