export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M16 2 L28 7 V15 C28 22.5 22.9 28.4 16 30 C9.1 28.4 4 22.5 4 15 V7 L16 2 Z"
        fill="url(#cs-grad)"
        stroke="#c98f42"
        strokeWidth="1.2"
      />
      <path d="M11 16 L14.5 19.5 L21.5 12" stroke="#0a0c16" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <defs>
        <linearGradient id="cs-grad" x1="4" y1="2" x2="28" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#c98f42" />
          <stop offset="1" stopColor="#8a7cf0" />
        </linearGradient>
      </defs>
    </svg>
  );
}
