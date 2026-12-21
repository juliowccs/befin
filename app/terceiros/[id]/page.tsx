"use client";

import { useParams } from "next/navigation";
import { ThirdPartyDetail } from "@/components/third-parties/third-party-detail";

export default function TerceiroDetailPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";

  return <ThirdPartyDetail id={id} />;
}
