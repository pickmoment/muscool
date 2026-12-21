import { useId } from 'react';

function Cloud({ x, y, k = 1 }: { x: number; y: number; k?: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${k})`}
      d="M0 0q1-8 11-8C14-28 38-31 43-13Q57-17 60-5Q74-7 76 0Z"
      fill="#fff8dd"
    />
  );
}
function Pine({ x, y, k = 1, c }: { x: number; y: number; k?: number; c: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`} fill={c}>
      <path d="M-2 0v-22h4V0M0-68l-13 28h5l-11 18h6L-22-9h44l-9-13h6L8-40h5Z" />
    </g>
  );
}
function Cat({ x, y, k = 1 }: { x: number; y: number; k?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`} fill="#273539">
      <path d="M-10 0Q-15-12-9-25L-13-30L-12-46L-5-40Q2-42 6-40L13-46L12-30L8-25Q16-10 12 0Z" />
      <path
        d="M10-3Q29-3 25 10T40 30"
        stroke="#273539"
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path d="M-9-26L8-25" stroke="#ff7847" strokeWidth="3" />
    </g>
  );
}
export default function Cover({ mood }: { mood: number }) {
  const id = useId().replaceAll(':', '');
  return (
    <svg
      className="mc-art"
      viewBox="0 0 300 240"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <filter id={id}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".64"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
      </defs>
      {mood === 0 ? (
        <>
          <rect width="300" height="240" fill="#ffd499" />
          <circle cx="188" cy="80" r="45" fill="#fff4bf" />
          <Cloud x={32} y={60} k={0.75} />
          <Cloud x={204} y={86} k={1.25} />
          <path d="M0 119Q36 83 73 109T161 124T248 113T310 89V240H0" fill="#f69a65" />
          <path d="M0 153Q64 98 155 156T300 135V240H0" fill="#db6d45" />
          <path d="M0 153Q38 121 95 160T200 167T300 153V240H0" fill="#a14e39" />
          <path d="M-3 0H39Q15 65 46 190H0M305 0H268Q294 65 263 190H302" fill="#dd7546" />
          <path d="M0 183H300V240H0" fill="#913e32" />
          <path d="M0 183H300L300 198H0" fill="#ffb25e" />
          <path d="M92 0V184M0 96H300" stroke="#a54b32" strokeWidth="7" />
          <g fill="#3a6348">
            {[-58, -21, 14, 47].map((r) => (
              <path
                key={r}
                transform={`rotate(${r} 61 156)`}
                d="M61 156Q37 116 62 104Q80 120 61 156"
              />
            ))}
          </g>
          <path fill="#ffe69d" d="M40 150H82L77 184H45Z" />
          <Cat x={166} y={185} k={1.65} />
          <path
            d="M207 46q6-6 10 0q6-9 11-6M228 60q6-6 10 0l7-5"
            stroke="#984535"
            strokeWidth="2.2"
            fill="none"
          />
        </>
      ) : mood === 1 ? (
        <>
          <rect width="300" height="240" fill="#293866" />
          <path d="M0 95Q160 11 300 109V240H0" fill="#394c89" />
          <circle cx="152" cy="77" r="33" fill="#ffedb7" />
          <circle cx="164" cy="64" r="29" fill="#394c89" />
          {Array.from({ length: 28 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 137 + 31) % 300}
              cy={11 + ((i * i * 37) % 95)}
              r={i % 3 === 1 ? 1.6 : 0.9}
              fill="#fffbd4"
            />
          ))}
          <path
            d="M52 51h15m-7-8v17m162 23h14m-7-7v14M179 19h10m-5-5v10"
            stroke="#ffefb9"
            strokeWidth="2"
          />
          <path d="M0 94l56-20 73 52 65-24 38 7 68-43v106H0" fill="#657dc1" />
          <path d="M0 115l69-16 102 45 129-36v91H0" fill="#444e98" />
          <path fill="#8196d5" d="M0 142H300V240H0z" />
          {[26, 44, 18, 54, 36, 76, 32, 64].map((w, i) => (
            <rect
              key={i}
              x={150 - w / 2 + ((i % 3) - 1) * 7}
              width={w}
              y={146 + i * 7}
              height="2.8"
              rx="1"
              fill="#ffe0ac"
            />
          ))}
          <path d="M0 158L119 186 0 208M300 140L208 159 300 161" fill="#1b3257" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Pine key={i} x={i * 17} y={172 + i * 2} k={1.6 - i * 0.19} c="#1b3257" />
          ))}
          <path d="M-5 221Q49 185 138 208T300 167V245H0" fill="#162949" />
          <Cat x={205} y={201} k={0.96} />
          <Pine x={275} y={202} k={1.7} c="#162949" />
        </>
      ) : mood === 2 ? (
        <>
          <rect width="300" height="240" fill="#99d6db" />
          <circle cx="190" cy="56" r="27" fill="#ffeba0" />
          <Cloud x={60} y={71} />
          <Cloud x={225} y={88} k={1.5} />
          <path d="M0 126Q64 66 149 105T300 97V240H0" fill="#71afa0" />
          <path d="M0 139Q42 101 148 124T300 110V240H0" fill="#a8cf70" />
          <path d="M0 155Q130 121 300 179V240H0" fill="#679844" />
          <path
            d="M161 120Q214 119 173 142T242 195L277 240H104Q68 201 159 159T161 120"
            fill="#ffdc8d"
          />
          {[30, 75, 251, 285].map((x, i) => (
            <g key={x}>
              <rect x={x - 3} y={76 + i * 11} height={82} width="7" fill="#654930" />
              <ellipse
                cx={x}
                cy={69 + i * 9}
                rx={i % 2 ? 24 : 37}
                ry={i % 2 ? 43 : 66}
                fill={i % 2 ? '#367b4a' : '#245b49'}
              />
            </g>
          ))}
          {Array.from({ length: 36 }, (_, i) => (
            <circle
              key={i}
              cx={i % 2 ? (i * 17) % 109 : 223 + ((i * 43) % 83)}
              cy={161 + ((i * 31) % 80)}
              r={2 + (i % 3)}
              fill={['#ffee92', '#fff4d3', '#ffac53'][i % 3]}
            />
          ))}
          <g transform="translate(156 172)">
            <path
              d="M0 0l-16 29m20-29l14 25"
              stroke="#213d39"
              strokeLinecap="round"
              strokeWidth="9"
            />
            <path d="M-7-26L7-28 15 4H-15Z" fill="#e55e32" />
            <circle cy="-34" r="10" fill="#613d2d" />
            <path d="M-17-35L-8-41Q0-57 10-40L18-36Z" fill="#ffbd38" />
            <rect x="-12" y="-22" width="18" height="22" rx="6" fill="#ffe29f" />
          </g>
          <path
            d="M173 60q6-7 12 0l9-6M140 51q4-4 8 1l6-5"
            fill="none"
            stroke="#2a6758"
            strokeWidth="2"
          />
        </>
      ) : (
        <>
          <rect width="300" height="240" fill="#ffb091" />
          <circle cx="220" cy="70" r="40" fill="#ffe979" />
          <Cloud x={6} y={70} k={1.2} />
          <Cloud x={169} y={84} k={0.65} />
          <path d="M0 122L62 88 97 113 142 93 210 127 300 89V191H0" fill="#ca6563" />
          <path d="M0 128H300V189H0" fill="#549ca3" />
          <path d="M0 146H75M89 136h60m64 10h40m-26 12h86" stroke="#f8edd4" strokeWidth="3" />
          <path d="M0 174H300V240H0" fill="#424658" />
          <path d="M0 220h69m44 0h89m40 0h65" stroke="#ffdc9f" strokeWidth="5" />
          <path
            d="M42 173Q74 90 44 28M44 36Q32 10-8 21Q28 24 44 36Q22 28 7 73Q32 49 44 36Q63 53 87 80Q87 44 44 36Q86 32 104 40Q80 12 44 36Q56 4 79 0"
            fill="#274c4f"
            stroke="#274c4f"
            strokeWidth="8"
          />
          <g transform="translate(82 107)">
            <path d="M0 74V15Q0 4 12 4H112Q127 4 133 18L150 47V74Z" fill="#ffedbf" />
            <path d="M0 45h150v29H0Z" fill="#ef5b37" />
            <rect x="9" y="13" width="40" height="24" rx="5" fill="#386475" />
            <rect x="56" y="13" width="38" height="24" rx="5" fill="#386475" />
            <path d="M102 13H122L137 37H102Z" fill="#386475" />
            <path d="M-3 72H154" stroke="#ffe5ae" strokeWidth="6" />
            {[30, 118].map((x) => (
              <g key={x}>
                <circle cx={x} cy="74" r="16" fill="#283446" />
                <circle cx={x} cy="74" r="7" fill="#ffdfa2" />
              </g>
            ))}
            <rect x="14" y="-11" width="82" height="15" rx="7" fill="#317572" />
            <rect x="31" y="-17" width="59" height="7" rx="3" fill="#ffe493" />
          </g>
        </>
      )}
      <rect
        width="100%"
        height="100%"
        opacity=".12"
        filter={`url(#${id})`}
        style={{ mixBlendMode: 'multiply' }}
      />
    </svg>
  );
}
