import { LlmScreen } from "@/features/system/llm-screen";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  return (
    <LlmScreen
      initialTab={tab === "subscriptions" ? "subscriptions" : "providers"}
    />
  );
}
