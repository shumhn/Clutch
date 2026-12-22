import { notFound } from "next/navigation";
import ClutchExperience from "../../ClutchExperience";

export default async function ClutchRoomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[a-f0-9]{32}$/.test(id)) notFound();
  return <ClutchExperience initialRoomId={id} />;
}
