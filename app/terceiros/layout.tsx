import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terceiros",
};

export default function TerceirosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
