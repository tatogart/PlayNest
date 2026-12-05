export type IconKind =
  | "play"
  | "create"
  | "join"
  | "friends"
  | "games"
  | "character"
  | "settings"
  | "news"
  | "sound"
  | "logo"
  | "network"
  | "star";
export function PixelIcon({
  kind,
  size = 36,
}: {
  kind: IconKind;
  size?: number;
}) {
  return (
    <svg
      className={"pixel-icon pixel-" + kind}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <g stroke="#29233d" strokeWidth="1.3" strokeLinejoin="miter">
        {kind === "play" || kind === "logo" ? (
          <>
            <path
              d="M5 5h14v2h2v12h-2v2h-4l-3-3-3 3H5v-2H3V7h2Z"
              fill="#b29aff"
            />
            <path d="M7 9v6m-3-3h6" stroke="#fffdf5" strokeWidth="2" />
            <path d="M15 10h2v2h-2Zm3 3h2v2h-2Z" fill="#fffdf5" stroke="none" />
          </>
        ) : kind === "create" ? (
          <>
            <path d="M2 5h8l2 3h10v13H2Z" fill="#8de0c2" />
            <path d="M2 9h20v12H2Z" fill="#b0f1d8" />
            <path d="M12 11v7m-3.5-3.5h7" stroke="#285f51" strokeWidth="2" />
          </>
        ) : kind === "join" ? (
          <>
            <path d="M12 3h8v18h-8Z" fill="#95d8ff" />
            <path d="m4 8 6 4-6 4v-3H1v-2h3Z" fill="#ffe194" />
            <path d="M16 12h1v2h-1Z" fill="#29233d" stroke="none" />
          </>
        ) : kind === "friends" ? (
          <>
            <path d="M4 3h7v8H4Z" fill="#ffb5a9" />
            <path d="M2 12h11v9H2Z" fill="#b8a3ff" />
            <path d="M14 5h6v7h-6Z" fill="#ffe2a2" />
            <path d="M14 14h8v7h-8Z" fill="#8de0c2" />
            <path d="M6 6h1m2 0h1m6 2h1m1 0h1" strokeWidth="1.5" />
          </>
        ) : kind === "games" ? (
          <>
            <path d="m3 5 13-3 6 6-3 13-13 1-4-7Z" fill="#ffb5a9" />
            <path d="m3 5 7 6 12-3M10 11 6 22" />
            <path
              d="M7 6h2v2H7Zm7-1h2v2h-2Zm0 10h2v2h-2Zm4-4h2v2h-2Zm-6 7h2v2h-2Z"
              fill="#fffdf5"
              stroke="none"
            />
          </>
        ) : kind === "character" ? (
          <>
            <path d="M5 2h14v4h2v12h-3v4H6v-4H3V6h2Z" fill="#ffe39a" />
            <path d="M5 2h14v5H5Z" fill="#7153ae" />
            <path d="M7 10h2v3H7Zm8 0h2v3h-2Z" fill="#29233d" stroke="none" />
            <path d="M9 16v2h6v-2" />
          </>
        ) : kind === "settings" ? (
          <>
            <path
              d="M9 2h6v4h3V4l3 3-2 3h3v5h-3v3h2l-3 3-3-2v3H9v-3H6v2l-3-3 2-3H2v-5h3V7H3l3-3 3 2Z"
              fill="#a6b1c9"
            />
            <path d="M9 9h6v6H9Z" fill="#e9e6f4" />
          </>
        ) : kind === "news" ? (
          <>
            <path d="M4 2h12l4 4v16H4Z" fill="#fffdf5" />
            <path d="M15 2v5h5M7 10h10M7 14h10M7 18h6" />
            <path d="M7 5h4v2H7Z" fill="#9d7ce2" stroke="none" />
          </>
        ) : kind === "sound" ? (
          <>
            <path d="M3 9h5l5-5v16l-5-5H3Z" fill="#ffe39a" />
            <path d="m16 8 3 4-3 4m4-12 3 8-3 8" />
          </>
        ) : kind === "star" ? (
          <path d="m12 2 3 6 7 1-5 5 1 8-6-4-6 4 1-8-5-5 7-1Z" fill="#ffe39a" />
        ) : (
          <>
            <path d="M3 2h18v13H3Z" fill="#b4a0f4" />
            <path d="M6 5h12v7H6Z" fill="#c6f7e3" />
            <path d="M10 15v4H4v3h16v-3h-6v-4Z" fill="#a6b1c9" />
          </>
        )}
      </g>
    </svg>
  );
}
