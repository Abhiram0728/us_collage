import { ImageResponse } from "next/og";

export const OG_ALT = "other half — long-distance photobooth";
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/png";

export function createOgImageResponse() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          backgroundColor: "#EDEAE3",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "56px 96px",
          color: "#121212",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-start",
            maxWidth: "520px",
          }}
        >
          <div
            style={{
              fontSize: "24px",
              letterSpacing: "-0.02em",
              color: "#3A3731",
              marginBottom: "18px",
            }}
          >
            other half
          </div>
          <svg
            width="42"
            height="42"
            viewBox="0 0 24 24"
            fill="#121212"
            style={{ marginBottom: "22px" }}
          >
            <path d="M12 1.5l2.9 7.2 7.6.6-5.8 5 1.8 7.5L12 17.8l-6.5 4 1.8-7.5-5.8-5 7.6-.6L12 1.5z" />
          </svg>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: "76px",
              fontWeight: 900,
              lineHeight: 0.94,
              letterSpacing: "-0.03em",
              textTransform: "uppercase",
            }}
          >
            <span>4 POSES</span>
            <span>1 SONG</span>
            <span>2 CITIES</span>
          </div>
          <div
            style={{
              marginTop: "24px",
              fontSize: "22px",
              color: "#5C584F",
            }}
          >
            long-distance black &amp; white photobooth
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            backgroundColor: "#F8F6F1",
            padding: "18px",
            gap: "10px",
            borderRadius: "4px",
            boxShadow: "0 24px 60px rgba(0,0,0,0.22)",
            border: "1px solid #DCD7CC",
          }}
        >
          {[0, 1, 2, 3].map((row) => (
            <div key={row} style={{ display: "flex", gap: "10px" }}>
              <div
                style={{
                  width: "134px",
                  height: "100px",
                  backgroundColor: row % 2 === 0 ? "#1D1D1D" : "#2D2D2D",
                }}
              />
              <div
                style={{
                  width: "134px",
                  height: "100px",
                  backgroundColor: "#0D0D0D",
                }}
              />
            </div>
          ))}
        </div>
      </div>
    ),
    OG_SIZE
  );
}
