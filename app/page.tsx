import type { Metadata } from "next";
import { headers } from "next/headers";
import { NextSignalApp } from "./components/NextSignalApp";

const PAGE_TITLE = "OpenWait | Active care while you wait";
const PAGE_DESCRIPTION =
  "A synthetic active waiting-room prototype with visible status, bounded at-home evidence and clinician-controlled review.";

function firstForwardedValue(value: string | null) {
  return value?.split(",", 1)[0]?.trim() || null;
}

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const candidateHost =
    firstForwardedValue(requestHeaders.get("x-forwarded-host")) ??
    firstForwardedValue(requestHeaders.get("host"));
  const host =
    candidateHost && /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(candidateHost)
      ? candidateHost
      : "localhost";
  const forwardedProtocol = firstForwardedValue(
    requestHeaders.get("x-forwarded-proto"),
  );
  const protocol =
    forwardedProtocol === "http" || forwardedProtocol === "https"
      ? forwardedProtocol
      : host.startsWith("localhost") || host.startsWith("127.0.0.1")
        ? "http"
        : "https";
  const origin = new URL(`${protocol}://${host}`);
  const socialImage = new URL("/og.png", origin).toString();

  return {
    metadataBase: origin,
    title: { absolute: PAGE_TITLE },
    description: PAGE_DESCRIPTION,
    openGraph: {
      type: "website",
      url: origin,
      siteName: "OpenWait",
      title: PAGE_TITLE,
      description: PAGE_DESCRIPTION,
      images: [
        {
          url: socialImage,
          width: 1_733,
          height: 907,
          alt: "OpenWait — active care while you wait",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: PAGE_TITLE,
      description: PAGE_DESCRIPTION,
      images: [socialImage],
    },
  };
}

export default function Home() {
  return <NextSignalApp />;
}
