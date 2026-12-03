import { ImageResponse } from "next/og";

export const dynamic = "force-static";

// The square mark, as a PNG, for places that do not take SVG: the agent registration file and link previews.
export function GET() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#f3efe4" }}>
        <svg width="390" height="210" viewBox="0 0 26 14">
          <circle cx="4" cy="7" r="3.2" fill="#2f45b8" />
          <circle cx="13" cy="7" r="3.2" fill="#2f45b8" />
          <circle cx="22" cy="7" r="3.2" fill="none" stroke="#c23a22" strokeWidth="1.6" />
          <path d="M19.6 4.6l4.8 4.8" stroke="#c23a22" strokeWidth="1.6" />
        </svg>
      </div>
    ),
    { width: 512, height: 512 },
  );
}
