const PATH = 'M0 262C120 262 170 120 330 140S560 250 690 214 800 96 856 74';

/** The gold route of an aspiration, drawn behind page headings. */
export function RouteLine() {
  return (
    <svg
      className="m-line"
      viewBox="0 0 900 320"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path className="m-line-path" d={PATH} pathLength={1} />
      <circle cx="330" cy="140" r="7" />
      <circle cx="690" cy="214" r="7" />
      <g className="m-line-exit">
        <g className="m-line-plane">
          <path d="M30 0L-20 -17L-9 0Z" />
          <path d="M30 0L-9 0L-20 17Z" />
        </g>
      </g>
    </svg>
  );
}
