import { requireAuth } from "@/lib/auth-utils";
import { AgentTerminal } from "@/features/agent-terminal/components/agent-terminal";

const Page = async () => {
  await requireAuth();

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] w-full">
      <AgentTerminal />
    </div>
  );
};

export default Page;
