import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #1a1333 0%, #111424 55%, #090b12 100%)",
          borderRadius: 40,
        }}
      >
        <svg width="160" height="160" viewBox="0 0 64 64" fill="none">
          <line x1="32" y1="32" x2="17" y2="18" stroke="#22d3ee" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="32" y1="32" x2="48" y2="19" stroke="#f59e0b" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="32" y1="32" x2="46" y2="47" stroke="#10b981" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="32" y1="32" x2="17" y2="46" stroke="#a78bfa" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="17" cy="18" r="5.5" fill="#22d3ee" />
          <circle cx="48" cy="19" r="5.5" fill="#f59e0b" />
          <circle cx="46" cy="47" r="5.5" fill="#10b981" />
          <circle cx="17" cy="46" r="4.5" fill="#c084fc" />
          <circle cx="32" cy="32" r="9" fill="#8b5cf6" stroke="#ffffff" strokeWidth="2.5" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
