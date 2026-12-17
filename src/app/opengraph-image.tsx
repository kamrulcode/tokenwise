import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "TokenWise — LLM Cost Optimizer";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          height: "100%",
          width: "100%",
          background: "#0f172a",
          color: "#f8fafc",
          padding: 64,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ fontSize: 28, color: "#94a3b8", marginBottom: 16 }}>TokenWise</div>
        <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.1 }}>Cut your LLM bill — with sourced prices</div>
        <div style={{ fontSize: 34, color: "#cbd5e1", marginTop: 28 }}>
          Routing · prompt caching · Batch · committed capacity — deterministic estimates across 6 provider groups.
        </div>
      </div>
    ),
    size,
  );
}
