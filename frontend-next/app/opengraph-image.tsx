import { ImageResponse } from "next/og";

export const alt = "lapausa — Matchday intelligence & player rankings";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#111417",
          color: "#F2F5F3",
          padding: "64px 72px",
          fontFamily: "sans-serif",
          backgroundImage:
            "radial-gradient(circle at 85% 20%, rgba(0, 210, 106, 0.18), transparent 45%)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
          <svg
            width="64"
            height="64"
            viewBox="0 0 64 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect width="64" height="64" rx="14" fill="#1B2023" />
            <path
              d="M12 18V46H26"
              stroke="#00D26A"
              strokeWidth="4.5"
              strokeLinecap="square"
            />
            <path
              d="M25 14L20 39H31"
              stroke="#F2F5F3"
              strokeWidth="5"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
            <path
              d="M31 46C41 46 49 38 54 18"
              stroke="#00D26A"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          </svg>
          <span
            style={{
              fontSize: "40px",
              fontWeight: 700,
              letterSpacing: "-0.02em",
            }}
          >
            lapausa
          </span>
          <span
            style={{
              marginLeft: "auto",
              fontSize: "22px",
              color: "#00D26A",
              fontWeight: 600,
            }}
          >
            lapausa.live
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "74px",
              fontWeight: 800,
              lineHeight: 0.98,
              letterSpacing: "-0.03em",
              textTransform: "uppercase",
            }}
          >
            Matchday Intelligence
          </div>
          <div
            style={{
              fontSize: "28px",
              color: "#95A19A",
              maxWidth: "920px",
              lineHeight: 1.35,
            }}
          >
            Expected goals (xG), Poisson scoreline forecasts, projected league
            tables & nine-position player rankings across Europe.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "16px",
            fontSize: "20px",
            fontWeight: 600,
            color: "#D8F5E5",
          }}
        >
          <div
            style={{
              border: "1px solid rgba(0, 210, 106, 0.35)",
              backgroundColor: "rgba(0, 210, 106, 0.1)",
              borderRadius: "10px",
              padding: "10px 18px",
            }}
          >
            Premier League
          </div>
          <div
            style={{
              border: "1px solid rgba(0, 210, 106, 0.35)",
              backgroundColor: "rgba(0, 210, 106, 0.1)",
              borderRadius: "10px",
              padding: "10px 18px",
            }}
          >
            La Liga
          </div>
          <div
            style={{
              border: "1px solid rgba(0, 210, 106, 0.35)",
              backgroundColor: "rgba(0, 210, 106, 0.1)",
              borderRadius: "10px",
              padding: "10px 18px",
            }}
          >
            Champions League
          </div>
          <div
            style={{
              border: "1px solid rgba(255, 255, 255, 0.18)",
              backgroundColor: "rgba(255, 255, 255, 0.05)",
              borderRadius: "10px",
              padding: "10px 18px",
            }}
          >
            European XI
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
