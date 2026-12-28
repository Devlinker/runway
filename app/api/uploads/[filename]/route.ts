import { NextResponse, type NextRequest } from "next/server";

const SAFE_FILENAME_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif)$/i;

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

const PROXY_GUARD_HEADER = "x-runway-upload-proxy";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  if (!SAFE_FILENAME_RE.test(filename)) {
    return NextResponse.json({ error: "Invalid filename." }, { status: 400 });
  }

  if (request.headers.get(PROXY_GUARD_HEADER) === "1") {
    return NextResponse.json(
      {
        error:
          "Upload proxy loop detected. Set BACKEND_URL to your backend server origin (not this Runway server).",
      },
      { status: 502 }
    );
  }

  const rawBackendUrl = (
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  if (!rawBackendUrl) {
    return NextResponse.json(
      {
        error:
          "Missing BACKEND_URL (or NEXT_PUBLIC_API_URL) for proxying /api/uploads images.",
      },
      { status: 502 }
    );
  }

  let upstreamUrl: URL;
  try {
    upstreamUrl = new URL(`${rawBackendUrl}/api/uploads/${filename}`);
  } catch {
    return NextResponse.json(
      { error: "Invalid BACKEND_URL configuration." },
      { status: 500 }
    );
  }

  const requestHost = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    request.nextUrl.host
  ).toLowerCase();

  if (upstreamUrl.host.toLowerCase() === requestHost) {
    return NextResponse.json(
      {
        error: `Upload proxy loop prevented: BACKEND_URL (${upstreamUrl.origin}) matches this Runway server (${requestHost}).`,
      },
      { status: 502 }
    );
  }

  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const fallbackType = MIME_BY_EXT[ext] ?? "application/octet-stream";

  try {
    const upstream = await fetch(upstreamUrl, {
      cache: "no-store",
      headers: {
        [PROXY_GUARD_HEADER]: "1",
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: "Image not found." },
        { status: upstream.status === 404 ? 404 : 502 }
      );
    }

    const bytes = await upstream.arrayBuffer();
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? fallbackType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    console.error("[GET /api/uploads/[filename]]", error);
    return NextResponse.json(
      {
        error: isTimeout
          ? "Timed out fetching uploaded image from backend."
          : "Unable to fetch uploaded image from backend.",
      },
      { status: isTimeout ? 504 : 502 }
    );
  }
}
