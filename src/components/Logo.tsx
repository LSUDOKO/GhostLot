/** GhostLot mark: a ghost rising out of a dashed lot line. Decorative; pair it with the name. */
export function Logo({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" className={className}>
      <rect
        x="9"
        y="38"
        width="46"
        height="17"
        rx="2"
        fill="none"
        stroke="#d98c8c"
        strokeWidth="2.5"
        strokeDasharray="4 3"
      />
      <path
        d="M20 44V27a12 12 0 0 1 24 0v17l-4-3-4 3-4-3-4 3-4-3z"
        fill="#efe6d2"
        style={{ filter: "drop-shadow(0 0 6px rgba(239,230,210,.45))" }}
      />
      <circle cx="27.5" cy="28" r="2.4" fill="#14110f" />
      <circle cx="36.5" cy="28" r="2.4" fill="#14110f" />
    </svg>
  );
}
