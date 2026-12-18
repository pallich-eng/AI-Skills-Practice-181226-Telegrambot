const CX = 200;
const CY = 222;
const STEPS = 19;

const onArc = (i, rx, ry) => {
  const t = (Math.PI * i) / STEPS;
  return [CX - rx * Math.cos(t), CY - ry * Math.sin(t)];
};

const crimps = Array.from({ length: STEPS + 1 }, (_, i) => onArc(i, 168, 176));
const pleats = Array.from({ length: STEPS - 1 }, (_, i) => [...onArc(i + 1, 156, 164), ...onArc(i + 1, 136, 144)]);
const blisters = [
  [150, 152, 19, 14],
  [232, 118, 15, 11],
  [274, 178, 22, 16],
  [204, 196, 13, 9],
  [108, 206, 12, 8],
  [190, 96, 8, 6],
  [318, 212, 10, 7],
];

// Їмо справа наліво: x показує, докуди вже з'їли. Останній укус прибирає все.
const fronts = [330, 278, 218, 158, 104];
const teeth = [20, 72, 124, 176, 228];

export const BITES = fronts.length + 1;

// depth < 0 відступає вправо: так на надкусі видно смужку начинки.
function Eaten({ x, depth = 0 }) {
  return (
    <>
      <rect width="400" height="262" fill="#fff" />
      <rect x={x - depth} width="400" height="262" />
      {teeth.map((y, i) => <circle key={y} cx={x - depth + (i % 2 ? 4 : -6)} cy={y} r="32" />)}
    </>
  );
}

export default function Cheburek({ eaten }) {
  const x = fronts[eaten - 1];
  const mask = (id) => (x ? `url(#${id})` : undefined);

  return (
    <svg className="cheburek" viewBox="0 0 400 262" aria-hidden="true">
      <defs>
        <radialGradient id="dough" cx=".42" cy=".35" r=".8">
          <stop offset="0" stopColor="#ffcf6b" />
          <stop offset=".5" stopColor="#eb9a35" />
          <stop offset="1" stopColor="#c26a1b" />
        </radialGradient>
        <mask id="bitten" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="262">
          {x && <Eaten x={x} />}
        </mask>
        <mask id="bitten-filling" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="262">
          {x && <Eaten x={x} depth={-16} />}
        </mask>
      </defs>
      {x && (
        <path d="M40 226A160 164 0 0 1 360 226V238H40Z" fill="#6e3214" mask={mask('bitten-filling')} />
      )}
      <g mask={mask('bitten')}>
        <g fill="#d98324" stroke="#8f4a14" strokeWidth="6">
          {crimps.map(([x, y]) => <circle key={x} cx={x} cy={y} r="19" />)}
        </g>
        <path d="M32 222A168 176 0 0 1 368 222Q368 240 346 240H54Q32 240 32 222Z" fill="url(#dough)" />
        <path d="M30 226Q32 243 54 243H346Q368 243 370 226" fill="none" stroke="#8f4a14" strokeWidth="6" strokeLinecap="round" />
        <g stroke="#a85a17" strokeWidth="5" strokeLinecap="round">
          {pleats.map(([x1, y1, x2, y2]) => <path key={x1} d={`M${x1} ${y1}L${x2} ${y2}`} />)}
        </g>
        <path d="M92 176Q108 112 168 88" fill="none" stroke="#fff0bd" strokeWidth="11" strokeLinecap="round" opacity=".8" />
        {blisters.map(([x, y, rx, ry]) => (
          <g key={x}>
            <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="#b3601a" />
            <ellipse cx={x - 2} cy={y - 3} rx={rx * 0.7} ry={ry * 0.6} fill="#d5842c" />
          </g>
        ))}
      </g>
    </svg>
  );
}
