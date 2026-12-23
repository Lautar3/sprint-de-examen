interface CactusMascotProps {
  size?: number;
  className?: string;
  animated?: boolean;
}

/**
 * Friendly flat/organic vector cactus mascot for Brotea.
 * Sage green body (#6B905C), smiling face with rosy cheeks, and a delicate pink flower (#E58CA4) on top.
 */
export function CactusMascot({
  size = 84,
  className = '',
  animated = true,
}: CactusMascotProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`cactus-mascot ${animated ? 'is-animated' : ''} ${className}`.trim()}
      aria-hidden="true"
      focusable="false"
    >
      {/* Subtle ground shadow */}
      <ellipse cx="60" cy="110" rx="28" ry="5" fill="rgba(58, 46, 37, 0.14)" />

      {/* Left stubby cactus arm */}
      <path
        d="M37 70H29C24.5817 70 21 66.4183 21 62V53C21 48.5817 24.5817 45 29 45C33.4183 45 37 48.5817 37 53V70Z"
        fill="#6B905C"
      />
      <path
        d="M29 50V62"
        stroke="#7FA570"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.7"
      />

      {/* Right stubby cactus arm (slightly higher, friendly wave) */}
      <path
        d="M83 64H91C95.4183 64 99 60.4183 99 56V47C99 42.5817 95.4183 39 91 39C86.5817 39 83 42.5817 83 47V64Z"
        fill="#6B905C"
      />
      <path
        d="M91 44V56"
        stroke="#7FA570"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.7"
      />

      {/* Rounded main cactus body */}
      <rect x="35" y="29" width="50" height="63" rx="25" fill="#6B905C" />

      {/* Soft vertical organic ribs */}
      <path
        d="M47 36C45.5 48 45.5 72 47 86"
        stroke="#7FA570"
        strokeWidth="2.6"
        strokeLinecap="round"
        opacity="0.65"
      />
      <path
        d="M60 33V86"
        stroke="#7FA570"
        strokeWidth="2.6"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M73 36C74.5 48 74.5 72 73 86"
        stroke="#7FA570"
        strokeWidth="2.6"
        strokeLinecap="round"
        opacity="0.65"
      />

      {/* Tiny cute soft spines */}
      <path
        d="M36 44L33 42M84 41L87 39M36 78L33 79M84 74L87 75"
        stroke="#8BB17C"
        strokeWidth="1.8"
        strokeLinecap="round"
      />

      {/* Warm terracotta planter pot */}
      <path
        d="M37 86H83L78.5 106C77.9 108.4 75.8 110 73.3 110H46.7C44.2 110 42.1 108.4 41.5 106L37 86Z"
        fill="#D6735B"
      />
      <rect x="33" y="81" width="54" height="9" rx="4.5" fill="#DE836C" />
      <path
        d="M43 96H77"
        stroke="#C15E46"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.35"
      />

      {/* Expressive friendly eyes (gentle occasional blink) */}
      <g className="cactus-eyes">
        <circle cx="50" cy="56" r="3.6" fill="#3A2E25" />
        <circle cx="70" cy="56" r="3.6" fill="#3A2E25" />
        {/* Eye sparkles */}
        <circle cx="48.8" cy="54.7" r="1.25" fill="#FBF8F1" />
        <circle cx="68.8" cy="54.7" r="1.25" fill="#FBF8F1" />
      </g>

      {/* Rosy cheeks */}
      <ellipse cx="43.5" cy="62" rx="4.2" ry="2.6" fill="#E58CA4" opacity="0.65" />
      <ellipse cx="76.5" cy="62" rx="4.2" ry="2.6" fill="#E58CA4" opacity="0.65" />

      {/* Warm friendly smile */}
      <path
        d="M54.5 62.5C56.2 65.5 63.8 65.5 65.5 62.5"
        stroke="#3A2E25"
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      {/* Delicate pink flower on top of head (#E58CA4 + warm center #DDA03C) */}
      <g className="cactus-flower">
        <ellipse cx="60" cy="18" rx="5.5" ry="7.2" fill="#E58CA4" />
        <ellipse
          cx="51.5"
          cy="22"
          rx="5.4"
          ry="6.8"
          transform="rotate(-48 51.5 22)"
          fill="#E58CA4"
        />
        <ellipse
          cx="68.5"
          cy="22"
          rx="5.4"
          ry="6.8"
          transform="rotate(48 68.5 22)"
          fill="#E58CA4"
        />
        <ellipse
          cx="54"
          cy="28"
          rx="5"
          ry="6.2"
          transform="rotate(-115 54 28)"
          fill="#EC9DB2"
        />
        <ellipse
          cx="66"
          cy="28"
          rx="5"
          ry="6.2"
          transform="rotate(115 66 28)"
          fill="#EC9DB2"
        />
        {/* Warm amber flower center */}
        <circle cx="60" cy="24" r="4.6" fill="#DDA03C" />
        <circle cx="58.7" cy="22.8" r="1.3" fill="#F6E4C1" opacity="0.85" />
      </g>
    </svg>
  );
}
