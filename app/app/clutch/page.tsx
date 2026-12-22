import { redirect } from "next/navigation";
import ClutchExperience from "./ClutchExperience";

export default async function ClutchLobbyPage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string | string[] }>;
}) {
  const { demo } = await searchParams;
  if (demo === "1") redirect("/clutch/demo");

  return <ClutchExperience />;
}
