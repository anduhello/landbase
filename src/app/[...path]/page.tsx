import Delivery from "@/components/Delivery";
import { user } from "@/lib/auth";
import { redirect, notFound } from "next/navigation";
import { one } from "@/lib/db";
import Studio from "@/components/Studio";
import { Chat } from "@/components/Chat";
export default async function Page({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const { path } = await params;
  if (path[0] === "report") {
    const r = one(
      "select delivery from releases where report_token=?",
      path[1] || "",
    );
    if (!r?.delivery) notFound();
    return <Delivery data={JSON.parse(r.delivery)} />;
  }
  if (path[0] === "share") {
    const r = one(
      "select snapshot,version from releases where id=?",
      path[1] || "",
    );
    if (!r) notFound();
    return (
      <main className="public">
        <h1>
          {JSON.parse(r.snapshot).name} · v{r.version}
        </h1>
        <Chat token={path[1]} />
      </main>
    );
  }
  const u = await user();
  if (!u && path[0] !== "login") redirect("/login");
  if (u && path[0] === "login") redirect("/dashboard");
  return <Studio email={u?.email || ""} path={path} />;
}
