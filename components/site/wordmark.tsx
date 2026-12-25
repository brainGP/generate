/** The wordmark is drawn as strokes over its own construction lines, like every lesson. */
export function Wordmark() {
  const guides = [70, 210, 350, 490, 630, 770].flatMap((x) => [`M${x} -14V134`]);
  return (
    <svg viewBox="-12 -16 964 152" role="img" aria-label="Contour" fill="none" stroke="#1d1717">
      <path d={`M-12 11H952M-12 109H952M-12 60H952${guides.join("")}`} strokeWidth="0.6" opacity="0.55" />
      <g strokeWidth="22" strokeLinejoin="miter" strokeMiterlimit="3">
        <path d="M107 27A49 49 0 1 0 107 93" />
        <circle cx="193" cy="60" r="49" />
        <path d="M277 120V22L357 98V0" />
        <path d="M385 11H489M437 11V120" />
        <circle cx="555" cy="60" r="49" />
        <path d="M640 0V62A44 47 0 0 0 728 62V0" />
        <path d="M770 120V11H818A29 29 0 0 1 818 69H770M812 69L852 120" />
      </g>
    </svg>
  );
}
