export default function LapausaLogo({ className = "h-8 w-auto" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center select-none ${className}`}>
      <svg
        viewBox="0 0 230 58"
        fill="none"
        aria-hidden="true"
        className="h-full w-auto"
      >
        <path
          d="M12 22V49H22"
          stroke="#cfa65b"
          strokeWidth="5"
          strokeLinecap="square"
        />
        <text
          x="22"
          y="39"
          fill="currentColor"
          fontFamily="var(--font-display), 'Barlow Condensed', system-ui, sans-serif"
          fontSize="41"
          fontWeight="800"
          fontStyle="italic"
          letterSpacing="-1"
        >
          lapausa
        </text>
        <path
          d="M32 49H138C176 49 200 37 221 8"
          stroke="#cfa65b"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </svg>
      <span className="sr-only">lapausa</span>
    </span>
  );
}
