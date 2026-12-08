import type { ReactNode } from 'react';

/**
 * Ilustracje przedmiotów sklepu, każda w polu 48×48. Te same rysunki trafiają
 * do sceny (jedzenie w łapkach, piłka, frisbee), więc sklep i pokój wyglądają
 * spójnie. Światło pada z lewej góry: jasna krawędź u góry, cień u dołu.
 */

const INK = '#2B211D';

/** Pięcioramienna gwiazda o promieniu `R` (wierzchołki) i `r` (wcięcia). */
export function starPath(cx: number, cy: number, R: number, r: number): string {
  const points = Array.from({ length: 10 }, (_, i) => {
    const radius = i % 2 ? r : R;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    return `${(cx + radius * Math.cos(angle)).toFixed(2)} ${(cy + radius * Math.sin(angle)).toFixed(2)}`;
  });
  return `M${points.join(' L')} Z`;
}

interface ShoeColors {
  upper: string;
  heel: string;
  toe: string;
  stripe: string;
  lace: string;
  sole: string;
  studs?: string;
}

function shoeGlyph({ upper, heel, toe, stripe, lace, sole, studs }: ShoeColors) {
  return (
    <>
      <ellipse cx={25} cy={43} rx={20} ry={2.4} fill="#000" opacity={0.16} />
      <path d="M6 35 V20 C6 18 7.5 17 9 17 H15 C16.5 17 17.5 18 18.5 19 L26 26 C30 28.5 37 28.5 41 31 C43 32.2 44 33.6 44 35 Z" fill={upper} />
      <path d="M6 35 V23 H12.4 C12.6 28 11.6 32 10.4 35 Z" fill={heel} />
      <path d="M34 28.6 C38 29.4 41.4 30.6 43 32.4 C43.6 33.2 44 34.2 44 35 H32.5 C32.5 32.6 33 30.4 34 28.6 Z" fill={toe} />
      <path d="M14 33 C21 32 27.4 29.6 31 25.4" fill="none" stroke={stripe} strokeWidth={3.2} strokeLinecap="round" />
      <path d="M19.5 21 l3.5 -2.6 M22.5 23.8 l3.5 -2.6 M25.5 26.4 l3.4 -2.4" stroke={lace} strokeWidth={1.6} strokeLinecap="round" />
      <path d="M8.6 19.6 H15" stroke="#fff" strokeOpacity={0.4} strokeWidth={2} strokeLinecap="round" />
      {studs && [8, 17, 29, 38].map(x => <rect key={x} x={x} y={39} width={4.4} height={4} rx={1.2} fill={studs} />)}
      <path d="M4 35 H44.6 C45.6 35 46 36 46 37.5 C46 39.5 44.5 41 42 41 H7 C5 41 4 39.6 4 38 Z" fill="#fff" />
      <path d="M4 38 H45.9 C45.6 39.8 44.2 41 42 41 H7 C5 41 4 39.6 4 38 Z" fill={sole} />
    </>
  );
}

function gloveGlyph(x: number, y: number, flip = false) {
  return (
    <g transform={`translate(${x} ${y})${flip ? ' matrix(-1 0 0 1 26 0)' : ''}`}>
      <path d="M2 14 C2 5 9 1 15 3 C21 4.6 24 10 23 17 C22 24 19 27 13 27 H8 C4 27 2 22 2 14 Z" fill="#D7263D" />
      <path d="M15 3 C21 4.6 24 10 23 17 C22 24 19 27 13 27 C17 20 18 10 15 3 Z" fill="#B11A2F" />
      <ellipse cx={22.4} cy={17} rx={3.8} ry={6.2} fill="#C21F36" transform="rotate(-12 22.4 17)" />
      <path d="M6 12 C7 8 10 6 13 6" fill="none" stroke="#fff" strokeOpacity={0.5} strokeWidth={2.2} strokeLinecap="round" />
      <rect x={5} y={25} width={15} height={9} rx={2.4} fill="#F7F7FA" />
      <rect x={5} y={28.4} width={15} height={2.4} fill="#D7263D" />
    </g>
  );
}

const GLYPHS: Record<string, ReactNode> = {
  /* ---------- Jedzenie ---------- */
  food_kibble: (
    <>
      <ellipse cx={24} cy={41} rx={17} ry={3} fill="#000" opacity={0.16} />
      <path d="M8 22 C10 16 15 12 24 12 C33 12 38 16 40 22 Z" fill="#B67A45" />
      {[
        [14, 19, '#C98A52'],
        [20, 15, '#A56B38'],
        [27, 16, '#C98A52'],
        [33, 19, '#A56B38'],
        [23, 20, '#D39B63'],
        [30, 21, '#B67A45'],
        [17, 22, '#A56B38'],
      ].map(([x, y, fill]) => (
        <circle key={`${x}-${y}`} cx={x as number} cy={y as number} r={3.4} fill={fill as string} />
      ))}
      <path d="M5 23 H43 L39 37 C38 40 36 41 33 41 H15 C12 41 10 40 9 37 Z" fill="#3D7FF0" />
      <path d="M5 23 H43 L42 27 H6 Z" fill="#6BA1FF" />
      <path d="M12 31 C13 35 14 37 16 38" fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={2} strokeLinecap="round" />
      <path d="M21 31 l3 -2.4 l3 2.4 l-1.2 3.6 h-3.6 Z" fill="#fff" opacity={0.85} />
    </>
  ),
  food_apple: (
    <>
      <ellipse cx={24} cy={42} rx={13} ry={2.6} fill="#000" opacity={0.16} />
      <path d="M24 14 C18 9 7 12 7 24 C7 34 14 42 20 42 C22 42 23 41 24 41 C25 41 26 42 28 42 C34 42 41 34 41 24 C41 12 30 9 24 14 Z" fill="#E5484D" />
      <path d="M24 14 C30 9 41 12 41 24 C41 34 34 42 28 42 C26 42 25 41 24 41 C30 36 33 26 24 14 Z" fill="#C7353B" />
      <path d="M12 21 C13 17 16 15 19 15" fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={2.6} strokeLinecap="round" />
      <path d="M24 15 C24 11 25 8 27 6" fill="none" stroke="#6B4226" strokeWidth={2.4} strokeLinecap="round" />
      <path d="M27 9 C31 4 37 5 39 8 C35 12 30 12 27 9 Z" fill="#4CAF6A" />
      <path d="M28 9 C32 8 35 8 38 8" fill="none" stroke="#2F8A4E" strokeWidth={1} />
    </>
  ),
  food_veggies: (
    <>
      <ellipse cx={24} cy={42} rx={17} ry={2.8} fill="#000" opacity={0.16} />
      <path d="M9 24 C6 16 12 10 18 13 C19 8 28 7 30 13 C36 10 42 16 39 24 Z" fill="#5DBB6E" />
      <path d="M12 24 C11 18 15 15 19 17 C21 13 27 13 29 17 C33 15 37 18 36 24 Z" fill="#7FD08A" />
      <path d="M25 9 l3 -5 l4 2 l-4 9 Z" fill="#F4923A" />
      <path d="M31 11 l5 -4 l3 3 l-6 7 Z" fill="#F7A54F" />
      <circle cx={16} cy={20} r={5} fill="#E5484D" />
      <path d="M13 18 a4 4 0 0 1 4 -2" fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={1.6} strokeLinecap="round" />
      <path d="M4 24 H44 C44 34 37 41 24 41 C11 41 4 34 4 24 Z" fill="#FBF3E6" />
      <path d="M4 24 H44 C44 26 43.6 27.6 43 29 H5 C4.4 27.6 4 26 4 24 Z" fill="#fff" />
      <path d="M10 33 C13 37 18 39 24 39" fill="none" stroke="#E7D6BC" strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  food_chicken_rice: (
    <>
      <ellipse cx={24} cy={38} rx={21} ry={6} fill="#000" opacity={0.14} />
      <ellipse cx={24} cy={34} rx={21} ry={8} fill="#F4F1EC" />
      <ellipse cx={24} cy={33} rx={15} ry={5} fill="#E3DED6" />
      <path d="M6 31 C6 22 14 18 21 20 C26 21 28 26 26 32 C22 36 8 36 6 31 Z" fill="#fff" />
      {[
        [10, 26],
        [15, 23],
        [20, 25],
        [13, 30],
        [19, 30],
        [23, 28],
      ].map(([x, y]) => (
        <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={2.2} ry={1.2} fill="#E9E4DA" transform={`rotate(${(x * 37) % 90} ${x} ${y})`} />
      ))}
      <path d="M22 30 C20 22 26 13 34 13 C40 13 43 18 41 24 C39 30 30 34 22 30 Z" fill="#C97A36" />
      <path d="M26 30 C30 31 36 28 39 23 C40 20 40 17 38 15 C42 16 44 20 41 25 C38 30 31 33 26 30 Z" fill="#A85E22" />
      <path d="M28 17 C30 15 33 15 35 16" fill="none" stroke="#fff" strokeOpacity={0.5} strokeWidth={2} strokeLinecap="round" />
      <path d="M36 13 L41 7" stroke="#F4EBDD" strokeWidth={4} strokeLinecap="round" />
      <circle cx={40.5} cy={5.5} r={2.6} fill="#F4EBDD" />
      <circle cx={43} cy={8.5} r={2.6} fill="#F4EBDD" />
      <circle cx={17} cy={21} r={1.6} fill="#5DBB6E" />
      <circle cx={11} cy={22.5} r={1.3} fill="#5DBB6E" />
    </>
  ),
  food_energy_bar: (
    <>
      <ellipse cx={24} cy={41} rx={17} ry={2.6} fill="#000" opacity={0.16} />
      <g transform="rotate(-18 24 24)">
        <rect x={9} y={8} width={22} height={18} rx={3} fill="#8A5A34" />
        <rect x={9} y={8} width={22} height={5} rx={2.5} fill="#A9744A" />
        {[
          [14, 15],
          [20, 12],
          [26, 16],
          [17, 21],
          [25, 22],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={1.7} fill="#F2D9A6" />
        ))}
        <path d="M7 22 H33 L35 26 L33 30 L35 34 L33 38 L35 42 H5 L7 38 L5 34 L7 30 L5 26 Z" fill="#FF6B2C" />
        <path d="M7 22 H33 L34 24 H6 Z" fill="#FF935F" />
        <path d="M22 26 L16 33 H20 L18 39 L25 31 H21 Z" fill="#fff" />
      </g>
    </>
  ),
  food_protein_shake: (
    <>
      <ellipse cx={24} cy={43} rx={11} ry={2.4} fill="#000" opacity={0.16} />
      <path d="M13 16 H35 L33 40 C33 42 31.5 43 30 43 H18 C16.5 43 15 42 15 40 Z" fill="#EEF3F8" />
      <path d="M14.3 26 H33.7 L33 40 C33 42 31.5 43 30 43 H18 C16.5 43 15 42 15 40 Z" fill="#F29BC0" />
      <path d="M14.3 26 H33.7 L33.5 29 H14.5 Z" fill="#F8BED6" />
      <path d="M18 19 L19 39" stroke="#fff" strokeOpacity={0.7} strokeWidth={2.4} strokeLinecap="round" />
      {[22, 27, 32].map(y => (
        <path key={y} d={`M29 ${y} h3.4`} stroke="#9AA9BA" strokeWidth={1.2} strokeLinecap="round" />
      ))}
      <rect x={11} y={10} width={26} height={7} rx={2.5} fill={INK} />
      <rect x={11} y={10} width={26} height={2.6} rx={1.3} fill="#4A3D38" />
      <path d="M19 10 V7 C19 5.5 20 5 21.5 5 H27 C28.5 5 29.5 5.5 29.5 7 V10 Z" fill="#3A2E2A" />
      <circle cx={31} cy={6} r={2} fill="#FF6B2C" />
    </>
  ),

  /* ---------- Zabawki ---------- */
  toy_ball: (
    <>
      <ellipse cx={24} cy={43} rx={13} ry={2.4} fill="#000" opacity={0.18} />
      <circle cx={24} cy={24} r={18} fill="#FF4D6D" />
      <path d="M24 6 A18 18 0 0 1 24 42 A26 26 0 0 0 24 6 Z" fill="#E03358" />
      <path d="M7 19 C16 13 32 13 41 19 C40.5 22 40.5 26 41 29 C32 23 16 23 7 29 C7.5 26 7.5 22 7 19 Z" fill="#fff" />
      <path d="M7 19 C16 13 32 13 41 19" fill="none" stroke="#FFD166" strokeWidth={2.2} />
      <path d="M7 29 C16 23 32 23 41 29" fill="none" stroke="#FFD166" strokeWidth={2.2} />
      <ellipse cx={17} cy={13} rx={5} ry={2.6} fill="#fff" opacity={0.55} transform="rotate(-28 17 13)" />
    </>
  ),
  toy_rope: (
    <>
      <ellipse cx={24} cy={41} rx={17} ry={2.4} fill="#000" opacity={0.16} />
      <path d="M5.5 31 l-4 2.6 M6.5 34.4 l-3.2 3.8 M10 35.6 l-0.6 4.6 M42.4 18 l4 -3 M43.4 21.6 l4.4 -1.2 M39.6 16 l1.4 -4.4" stroke="#D2B985" strokeWidth={2.6} strokeLinecap="round" />
      <path d="M10 29 C18 17 30 35 38 21" fill="none" stroke="#E8D3A8" strokeWidth={8} strokeLinecap="round" />
      <path d="M10 29 C18 17 30 35 38 21" fill="none" stroke="#3D7FF0" strokeWidth={8} strokeDasharray="3.4 6" strokeDashoffset={-4} />
      <path d="M11 27 C18 17.4 29 33 36.6 20" fill="none" stroke="#fff" strokeOpacity={0.3} strokeWidth={2} strokeLinecap="round" />
      <circle cx={9.5} cy={30} r={6.8} fill="#E8D3A8" />
      <circle cx={38.5} cy={20.5} r={6.8} fill="#E8D3A8" />
      <path d="M5 33 a6 6 0 0 0 8 2.4 M34 23.6 a6 6 0 0 0 8 2.4" fill="none" stroke="#C9AE7A" strokeWidth={2} strokeLinecap="round" />
      <path d="M5.4 27.6 a5 5 0 0 1 4.6 -3 M34.4 18 a5 5 0 0 1 4.6 -3" fill="none" stroke="#fff" strokeOpacity={0.65} strokeWidth={1.8} strokeLinecap="round" />
    </>
  ),
  toy_chew: (
    <>
      <ellipse cx={24} cy={41} rx={17} ry={2.4} fill="#000" opacity={0.16} />
      <g transform="rotate(-24 24 24)">
        <rect x={11} y={19} width={26} height={10} rx={5} fill="#FBF1DF" />
        {[
          [10, 18],
          [10, 30],
          [38, 18],
          [38, 30],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={6.4} fill="#FBF1DF" />
        ))}
        <path d="M13 27 H35 C36 29 37 31 38 32 C34 37 31 33 30 29 H18 C17 33 14 37 10 32 C11 31 12 29 13 27 Z" fill="#E6D5B8" />
        <path d="M7 15 a5 5 0 0 1 5 -3 M15 21 H28" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
      </g>
    </>
  ),
  toy_frisbee: (
    <>
      <ellipse cx={24} cy={40} rx={18} ry={2.6} fill="#000" opacity={0.16} />
      <ellipse cx={24} cy={26} rx={21} ry={10} fill="#2563D9" />
      <ellipse cx={24} cy={23} rx={21} ry={10} fill="#3D7FF0" />
      <ellipse cx={24} cy={23} rx={14} ry={6.2} fill="#6BA1FF" />
      <ellipse cx={24} cy={23} rx={7} ry={3} fill="#3D7FF0" />
      <path d="M8 19 C12 15 19 13.4 25 13.4" fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  toy_dumbbells: (
    <>
      <ellipse cx={24} cy={41} rx={18} ry={2.4} fill="#000" opacity={0.16} />
      <g transform="rotate(-20 24 24)">
        <rect x={13} y={21} width={22} height={6} rx={2} fill="#B9C1CD" />
        <rect x={13} y={21} width={22} height={2.2} rx={1} fill="#E4E8EE" />
        {[4, 35].map(x => (
          <g key={x}>
            <rect x={x} y={11} width={9} height={26} rx={3.4} fill="#FF6B2C" />
            <rect x={x} y={11} width={9} height={7} rx={3.4} fill="#FF935F" />
            <rect x={x} y={30} width={9} height={7} rx={3.4} fill="#D9501A" />
          </g>
        ))}
        <rect x={1} y={16} width={4} height={16} rx={2} fill="#3A2E2A" />
        <rect x={43} y={16} width={4} height={16} rx={2} fill="#3A2E2A" />
      </g>
    </>
  ),
  toy_treadmill: (
    <>
      <ellipse cx={24} cy={43} rx={19} ry={2.4} fill="#000" opacity={0.16} />
      <path d="M33 34 L37 9" stroke="#8D97A8" strokeWidth={3.4} strokeLinecap="round" />
      <path d="M30 34 L34 12" stroke="#B9C1CD" strokeWidth={2} strokeLinecap="round" />
      <rect x={29} y={5} width={15} height={9} rx={3} fill="#2B303B" transform="rotate(8 36 9)" />
      <rect x={31.5} y={7} width={10} height={4.6} rx={1.4} fill="#7CE0A3" transform="rotate(8 36 9)" />
      <path d="M30 20 L21 22" stroke="#8D97A8" strokeWidth={3} strokeLinecap="round" />
      <path d="M4 34 H40 C43 34 44 36 44 38 C44 40 43 42 40 42 H6 C3 42 2 40 2 38 C2 36 2.6 34 4 34 Z" fill="#2B303B" />
      <rect x={5} y={32} width={34} height={5} rx={2.5} fill="#4A5262" />
      <path d="M9 34.5 h5 M18 34.5 h5 M27 34.5 h5" stroke="#8D97A8" strokeWidth={1.6} strokeLinecap="round" />
      <circle cx={8} cy={40} r={1.8} fill="#FF6B2C" />
    </>
  ),

  /* ---------- Ubranka ---------- */
  wear_wristbands: (
    <>
      <ellipse cx={24} cy={42} rx={17} ry={2.4} fill="#000" opacity={0.16} />
      {[
        [5, 18, '#FF4D6D', '#E03358', '#FF8AA0'],
        [24, 12, '#FF6B2C', '#D9501A', '#FF935F'],
      ].map(([x, y, base, shade, light]) => (
        <g key={x as number} transform={`translate(${x} ${y})`}>
          <path d="M0 5 C0 2 4 0 9.5 0 C15 0 19 2 19 5 V19 C19 22 15 24 9.5 24 C4 24 0 22 0 19 Z" fill={base as string} />
          <path d="M13 0.6 C17 1.4 19 3 19 5 V19 C19 21 17 22.6 13 23.4 Z" fill={shade as string} />
          <ellipse cx={9.5} cy={5} rx={9.5} ry={4.6} fill={light as string} />
          <ellipse cx={9.5} cy={5} rx={6} ry={2.6} fill={shade as string} />
          <path d="M0 11 C3 13.6 16 13.6 19 11 V14 C16 16.6 3 16.6 0 14 Z" fill="#fff" opacity={0.9} />
        </g>
      ))}
    </>
  ),
  wear_cap: (
    <>
      <ellipse cx={24} cy={39} rx={19} ry={2.6} fill="#000" opacity={0.16} />
      <path d="M6 30 C6 16 14 9 25 9 C36 9 40 18 40 28 Z" fill="#E4572E" />
      <path d="M25 9 C36 9 40 18 40 28 L30 29 C31 21 29 13 25 9 Z" fill="#C44420" />
      <path d="M25 9 C22 14 20 21 20 29" fill="none" stroke="#B93C1A" strokeWidth={1.2} />
      <path d="M5 29 C16 26 32 26 46 31 C46 35 42 37 36 36 C26 34 14 33 5 33 Z" fill="#B93C1A" />
      <path d="M5 29 C16 26 32 26 46 31 C38 30 20 29 5 31 Z" fill="#E96A45" />
      <circle cx={25} cy={8.5} r={2.6} fill="#FFD166" />
      <path d="M11 22 C12 17 15 14 19 12.6" fill="none" stroke="#fff" strokeOpacity={0.5} strokeWidth={2.2} strokeLinecap="round" />
    </>
  ),
  wear_headband: (
    <>
      <ellipse cx={23} cy={41} rx={17} ry={2.4} fill="#000" opacity={0.16} />
      <ellipse cx={22} cy={20} rx={16} ry={8} fill="none" stroke="#1E4FB3" strokeWidth={8} />
      <path d="M40 17 L47 11 L46 19.6 L47.6 26 L40 23 Z" fill="#2563D9" />
      <path d="M6 20 C6 32 38 32 38 20" fill="none" stroke="#3D7FF0" strokeWidth={10} strokeLinecap="round" />
      <path d="M6 22.4 C8 32 36 32 38 22.4" fill="none" stroke="#fff" strokeOpacity={0.92} strokeWidth={2.4} strokeLinecap="round" />
      <path d="M5 16 C7 26 20 28 22 28" fill="none" stroke="#6BA1FF" strokeWidth={1.6} strokeLinecap="round" />
      <circle cx={39.4} cy={20.4} r={3.6} fill="#1E4FB3" />
    </>
  ),
  wear_sunglasses: (
    <>
      <ellipse cx={24} cy={38} rx={18} ry={2.2} fill="#000" opacity={0.14} />
      <path d="M3 17 H45" stroke={INK} strokeWidth={3} strokeLinecap="round" />
      <path d="M4 17 H21 C21.6 25 19 32 13 32 C7 32 3.4 25 4 17 Z" fill="#1B1B22" />
      <path d="M27 17 H44 C44.6 25 41 32 35 32 C29 32 26.4 25 27 17 Z" fill="#1B1B22" />
      <path d="M21 19 C23 17.6 25 17.6 27 19" fill="none" stroke={INK} strokeWidth={2.6} />
      <path d="M7 20 L15 20 L9 28 Z" fill="#6BA1FF" opacity={0.55} />
      <path d="M30 20 L38 20 L32 28 Z" fill="#6BA1FF" opacity={0.55} />
      <path d="M17 20 l-5 9 M40 20 l-5 9" stroke="#fff" strokeOpacity={0.35} strokeWidth={1.6} strokeLinecap="round" />
    </>
  ),
  wear_sneakers: (
    <>
      <ellipse cx={25} cy={42} rx={20} ry={2.4} fill="#000" opacity={0.16} />
      <path d="M6 35 V20 C6 18 7.5 17 9 17 H15 C16.5 17 17.5 18 18.5 19 L26 26 C30 28.5 37 28.5 41 31 C43 32.2 44 33.6 44 35 Z" fill="#F7F7FA" />
      <path d="M6 35 V23 H12.4 C12.6 28 11.6 32 10.4 35 Z" fill="#3D7FF0" />
      <path d="M34 28.6 C38 29.4 41.4 30.6 43 32.4 C43.6 33.2 44 34.2 44 35 H32.5 C32.5 32.6 33 30.4 34 28.6 Z" fill="#DCE0E8" />
      <path d="M14 33 C21 32 27.4 29.6 31 25.4" fill="none" stroke="#3D7FF0" strokeWidth={3.2} strokeLinecap="round" />
      <path d="M19.5 21 l3.5 -2.6 M22.5 23.8 l3.5 -2.6 M25.5 26.4 l3.4 -2.4" stroke={INK} strokeWidth={1.6} strokeLinecap="round" />
      <path d="M8.6 19.6 H15" stroke="#C9CED8" strokeWidth={2} strokeLinecap="round" />
      <path d="M4 35 H44.6 C45.6 35 46 36 46 37.5 C46 39.5 44.5 41 42 41 H7 C5 41 4 39.6 4 38 Z" fill="#fff" />
      <path d="M4 38 H45.9 C45.6 39.8 44.2 41 42 41 H7 C5 41 4 39.6 4 38 Z" fill="#FF6B2C" />
    </>
  ),
  wear_cape: (
    <>
      <ellipse cx={24} cy={43} rx={16} ry={2.2} fill="#000" opacity={0.16} />
      <path d="M14 8 H34 C38 20 43 30 45 40 C40 36 36 40 32 37 C28 41 24 37 20 40 C16 36 10 40 3 40 C5 30 10 20 14 8 Z" fill="#D7263D" />
      <path d="M26 8 H34 C38 20 43 30 45 40 C40 36 36 40 32 37 C31 26 29 16 26 8 Z" fill="#B11A2F" />
      <path d="M17 12 C14 20 11 28 9 35" fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={2.4} strokeLinecap="round" />
      <path d="M12 5 H36 C37 5 38 6 37.6 7.4 L36 11 H12 L10.4 7.4 C10 6 11 5 12 5 Z" fill="#F0364E" />
      <circle cx={24} cy={8.4} r={4.2} fill="#FFC53D" />
      <path d="M24 5.6 l0.9 1.9 l2.1 0.2 l-1.6 1.4 l0.5 2 l-1.9 -1.1 l-1.9 1.1 l0.5 -2 l-1.6 -1.4 l2.1 -0.2 Z" fill="#fff" />
    </>
  ),

  /* ---------- Jedzenie premium ---------- */
  food_oatmeal: (
    <>
      <ellipse cx={24} cy={42} rx={17} ry={2.8} fill="#000" opacity={0.16} />
      <ellipse cx={24} cy={23} rx={19} ry={7} fill="#F1DDB8" />
      <ellipse cx={24} cy={21.6} rx={15} ry={4.4} fill="#F8EBD0" />
      <circle cx={15} cy={20.6} r={3.2} fill="#E5484D" />
      <path d="M13 19.6 a3 3 0 0 1 2.4 -1.6" fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={1.2} strokeLinecap="round" />
      <circle cx={22} cy={22} r={2.4} fill="#5B4BD6" />
      <circle cx={26.6} cy={19.4} r={2.4} fill="#4A3BB8" />
      <ellipse cx={33} cy={21.4} rx={3.6} ry={2.3} fill="#FFE27A" />
      <ellipse cx={33} cy={21.4} rx={1.6} ry={1} fill="#F2CB52" />
      <path d="M4 24 H44 C44 34 37 41 24 41 C11 41 4 34 4 24 Z" fill="#FF935F" />
      <path d="M4 24 H44 C44 26 43.6 27.6 43 29 H5 C4.4 27.6 4 26 4 24 Z" fill="#FFB48C" />
      <path d="M10 33 C13 37 18 39 24 39" fill="none" stroke="#D9501A" strokeOpacity={0.5} strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  food_smoothie: (
    <>
      <ellipse cx={24} cy={43.4} rx={10} ry={2.2} fill="#000" opacity={0.16} />
      <path d="M27 22 L32 4" stroke="#3D7FF0" strokeWidth={3} strokeLinecap="round" />
      <path d="M30 11.4 L31 7.8" stroke="#fff" strokeWidth={3} />
      <path d="M13 14 H35 L32 40 C32 42 30.5 43 29 43 H19 C17.5 43 16 42 16 40 Z" fill="#B56BD6" />
      <path d="M25 14 H35 L32 40 C32 42 30.5 43 29 43 H26 Z" fill="#9A4FC0" />
      <path d="M13 14 H35 L34.5 18.4 H13.5 Z" fill="#E3B5F2" />
      <path d="M18 21 L19.4 38" stroke="#fff" strokeOpacity={0.5} strokeWidth={2.4} strokeLinecap="round" />
      <circle cx={13.6} cy={13} r={4.8} fill="#E5484D" />
      <path d="M13.6 8.6 l-3 -1.6 l1 2.6 Z M13.6 8.6 l3 -1.6 l-1 2.6 Z" fill="#4CAF6A" />
      <circle cx={12.2} cy={12.4} r={0.6} fill="#FFE27A" />
      <circle cx={15} cy={14.6} r={0.6} fill="#FFE27A" />
    </>
  ),
  food_salmon: (
    <>
      <ellipse cx={24} cy={38} rx={21} ry={6} fill="#000" opacity={0.14} />
      <ellipse cx={24} cy={34} rx={21} ry={8} fill="#F4F1EC" />
      <ellipse cx={24} cy={33} rx={15} ry={5} fill="#E3DED6" />
      <path d="M8 30 C13 37 30 37 35 30 C36 26 34 22 28 20.6 C18 18 8 22 8 30 Z" fill="#D96A4C" />
      <path d="M8 29 C8 21 18 17 28 19.6 C34 21 36 25 35 29 C29 34 13 34 8 29 Z" fill="#F58C6E" />
      <path d="M14 22.6 q2.4 4.4 0 9 M20 20.6 q2.6 5.6 0 11.6 M26 20.4 q2.6 5.6 0 11.4 M31.4 22 q2 4 0 8.4" fill="none" stroke="#FBC2AE" strokeWidth={1.5} strokeLinecap="round" />
      <circle cx={39} cy={25} r={4} fill="#4CAF6A" />
      <circle cx={42.6} cy={28.4} r={3.2} fill="#5DBB6E" />
      <circle cx={37.6} cy={29} r={3} fill="#3F9A5E" />
      <circle cx={11} cy={20} r={5.4} fill="#FFD84A" />
      <circle cx={11} cy={20} r={3.8} fill="#FFF3B0" />
      <path d="M11 16.2 V23.8 M7.2 20 H14.8" stroke="#FFD84A" strokeWidth={1} />
    </>
  ),
  food_pancakes: (
    <>
      <ellipse cx={24} cy={42.6} rx={18} ry={2.6} fill="#000" opacity={0.16} />
      <ellipse cx={24} cy={39} rx={20} ry={4.6} fill="#F4F1EC" />
      {[34, 28, 22].map(y => (
        <g key={y}>
          <ellipse cx={24} cy={y + 3} rx={15} ry={5} fill="#C98A52" />
          <ellipse cx={24} cy={y} rx={15} ry={5} fill="#F2C47E" />
        </g>
      ))}
      <path d="M12 22 C12 18.4 36 18.4 36 22 C36 25 33.6 25 33.4 29 C33.2 31.4 30 31.4 30 28.6 C30 25.4 21 26 18.6 26 C18.6 30 15 30 15 27 C14.6 25 12 24.4 12 22 Z" fill="#A85E22" />
      <path d="M15 21.4 C18 20 22 19.6 26 19.8" fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={1.4} strokeLinecap="round" />
      <rect x={19.6} y={16.6} width={8.4} height={5.2} rx={1.2} fill="#FFE27A" />
      <rect x={19.6} y={16.6} width={8.4} height={1.8} rx={0.9} fill="#FFF3B0" />
      <circle cx={32} cy={19.6} r={2.4} fill="#5B4BD6" />
      <circle cx={15.6} cy={19.4} r={2} fill="#E5484D" />
    </>
  ),
  food_sushi: (
    <>
      <ellipse cx={24} cy={43} rx={19} ry={2.4} fill="#000" opacity={0.16} />
      <path d="M9 13 L41 6 M11 16.4 L43 10" stroke="#E6BC84" strokeWidth={2} strokeLinecap="round" />
      <rect x={7} y={38} width={6} height={4} rx={1} fill="#7A5236" />
      <rect x={35} y={38} width={6} height={4} rx={1} fill="#7A5236" />
      <rect x={3} y={32} width={42} height={7} rx={2} fill="#A8743F" />
      <rect x={3} y={32} width={42} height={2.4} rx={1.2} fill="#C99A5E" />
      {[
        [10, '#F58C6E'],
        [38, '#5DBB6E'],
      ].map(([x, filling]) => (
        <g key={x as number}>
          <rect x={(x as number) - 6.4} y={21} width={12.8} height={12} rx={3} fill="#2B303B" />
          <ellipse cx={x as number} cy={21} rx={6.4} ry={3.2} fill="#fff" />
          <ellipse cx={x as number} cy={21} rx={2.6} ry={1.4} fill={filling as string} />
        </g>
      ))}
      <rect x={17} y={25.6} width={14} height={7.4} rx={3.6} fill="#fff" />
      <path d="M16 26.6 C16 20.6 32 20.6 32 26.6 C32 28.4 16 28.4 16 26.6 Z" fill="#F58C6E" />
      <path d="M20 23.2 l1.4 4 M24 22.4 v4.8 M28 23.2 l-1.4 4" stroke="#FBC2AE" strokeWidth={1.3} strokeLinecap="round" />
    </>
  ),
  food_steak: (
    <>
      <ellipse cx={24} cy={38} rx={21} ry={6} fill="#000" opacity={0.14} />
      <ellipse cx={24} cy={34} rx={21} ry={8} fill="#F4F1EC" />
      <ellipse cx={24} cy={33} rx={15} ry={5} fill="#E3DED6" />
      <path d="M34 31 l8 -9 l3.4 2.6 l-7 9.4 Z" fill="#F4923A" />
      <path d="M30 35.6 l11 -3 l1 4 l-10 2.4 Z" fill="#F7A54F" />
      <path d="M7 29 C5 21 13 15 23 16 C31 17 36 21 35 27 C34 33 26 35 18 34.4 C12 34 8 32.4 7 29 Z" fill="#9A4A32" stroke="#F1DCC6" strokeWidth={2.2} />
      <path d="M13 22.4 l8 8.6 M19 19.6 l9 9.6 M25.4 18.6 l6.6 7" stroke="#5E2A1B" strokeWidth={2} strokeLinecap="round" />
      <circle cx={13.4} cy={28.4} r={2.4} fill="#F4EBDD" />
      <path d="M11 20 C13 18.4 16 17.6 19 17.6" fill="none" stroke="#fff" strokeOpacity={0.3} strokeWidth={1.6} strokeLinecap="round" />
      <circle cx={30.4} cy={15.6} r={1.6} fill="#5DBB6E" />
      <circle cx={34} cy={18} r={1.3} fill="#4CAF6A" />
    </>
  ),
  food_acai: (
    <>
      <ellipse cx={24} cy={42} rx={17} ry={2.8} fill="#000" opacity={0.16} />
      <ellipse cx={24} cy={23} rx={19} ry={7} fill="#5A2A6B" />
      <ellipse cx={24} cy={21.6} rx={15} ry={4.4} fill="#6E3682" />
      {[
        [13, 21.4],
        [18, 19.4],
        [23.4, 18.6],
      ].map(([x, y]) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx={3.2} ry={2.1} fill="#FFE8A0" />
          <ellipse cx={x} cy={y} rx={1.3} ry={0.8} fill="#F2CB52" />
        </g>
      ))}
      <circle cx={30} cy={19.6} r={2.7} fill="#E5484D" />
      <circle cx={34.6} cy={22} r={2.5} fill="#C7353B" />
      {[
        [20, 23],
        [25, 22.6],
        [28.6, 23.6],
        [16, 23.6],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={1} fill="#D9A45F" />
      ))}
      <path d="M4 24 H44 C44 34 37 41 24 41 C11 41 4 34 4 24 Z" fill="#8A5A34" />
      <path d="M4 24 H44 C44 26 43.6 27.6 43 29 H5 C4.4 27.6 4 26 4 24 Z" fill="#A9744A" />
      <path d="M10 33 C13 37 18 39 24 39" fill="none" stroke="#6B4226" strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  food_pizza: (
    <>
      <ellipse cx={24} cy={41} rx={19} ry={3} fill="#000" opacity={0.16} />
      <ellipse cx={24} cy={27} rx={21} ry={14} fill="#C98A52" />
      <ellipse cx={24} cy={25} rx={21} ry={14} fill="#E9BE7A" />
      <ellipse cx={24} cy={25} rx={17.4} ry={11} fill="#D8432F" />
      <ellipse cx={24} cy={25} rx={16} ry={10} fill="#FFD166" />
      <path d="M24 15 V35 M8 25 H40" stroke="#E0A93C" strokeWidth={1} />
      {[
        [16, 21.6],
        [27.4, 19],
        [32.6, 27.6],
        [19.6, 30],
        [25.4, 25],
      ].map(([x, y]) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx={3.2} ry={2.5} fill="#C7353B" />
          <ellipse cx={x - 0.8} cy={y - 0.7} rx={1} ry={0.6} fill="#fff" opacity={0.4} />
        </g>
      ))}
      <ellipse cx={21.6} cy={19.4} rx={2.2} ry={1.1} fill="#4CAF6A" transform="rotate(-24 21.6 19.4)" />
      <ellipse cx={31} cy={23} rx={2.2} ry={1.1} fill="#4CAF6A" transform="rotate(30 31 23)" />
      <ellipse cx={13.6} cy={27} rx={2} ry={1} fill="#4CAF6A" transform="rotate(14 13.6 27)" />
      <path d="M6 20 C9 15 15 12.4 21 11.6" fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  food_cake: (
    <>
      <ellipse cx={24} cy={43.4} rx={18} ry={2.4} fill="#000" opacity={0.16} />
      <ellipse cx={24} cy={40} rx={20} ry={4} fill="#F4F1EC" />
      <path d="M8 26 H40 V37 C40 39.4 33 41 24 41 C15 41 8 39.4 8 37 Z" fill="#F8BED6" />
      <path d="M30 26 H40 V37 C40 38.6 36 40 30 40.6 Z" fill="#F29BC0" />
      <path d="M8 34 C8 36.4 40 36.4 40 34" fill="none" stroke="#E5484D" strokeWidth={2} />
      <ellipse cx={24} cy={26} rx={16} ry={5} fill="#fff" />
      <path d="M8 26 V29 C8 31 11 31 11.5 29 C12 32 16 32.5 17 30 C18 33 22 33 23.5 30.5 C25 33 29 33 30.5 30 C31.5 32.5 35.5 32 36.5 29 C37 31 40 31 40 29 V26 C40 28.8 8 28.8 8 26 Z" fill="#fff" />
      <circle cx={15} cy={24.6} r={2.3} fill="#E5484D" />
      <circle cx={33} cy={24.6} r={2.3} fill="#E5484D" />
      <rect x={22.6} y={12} width={2.8} height={13} rx={1} fill="#3D7FF0" />
      <path d="M22.6 16 l2.8 -1.6 M22.6 20 l2.8 -1.6" stroke="#fff" strokeWidth={1} />
      <path d="M24 4 C26.4 7.4 27 9.4 24 11.6 C21 9.4 21.6 7.4 24 4 Z" fill="#FFC53D" />
      <path d="M24 7.4 C25 9 25.2 10 24 11 C22.8 10 23 9 24 7.4 Z" fill="#FF6B2C" />
    </>
  ),
  food_feast: (
    <>
      <ellipse cx={24} cy={42.4} rx={20} ry={2.6} fill="#000" opacity={0.16} />
      <ellipse cx={24} cy={37.4} rx={21} ry={5} fill="#C98A00" />
      <ellipse cx={24} cy={36} rx={21} ry={5} fill="#FFC53D" />
      <path d="M6 35 C6 20 14 12 24 12 C34 12 42 20 42 35 C42 37.6 6 37.6 6 35 Z" fill="#D5DAE2" />
      <path d="M24 12 C34 12 42 20 42 35 C42 36 39 36.8 34 37.2 C34.6 27 31 17 24 12 Z" fill="#B1B9C6" />
      <path d="M11 30 C12 22.6 16 17.4 21 15" fill="none" stroke="#fff" strokeOpacity={0.75} strokeWidth={2.6} strokeLinecap="round" />
      <circle cx={24} cy={10} r={3.4} fill="#FFC53D" />
      <circle cx={23} cy={9} r={1.1} fill="#fff" opacity={0.7} />
      <path d={starPath(24, 26.4, 6.6, 2.9)} fill="#FFC53D" />
    </>
  ),

  /* ---------- Zabawki premium ---------- */
  toy_plush: (
    <>
      <ellipse cx={24} cy={44} rx={14} ry={2.2} fill="#000" opacity={0.16} />
      <ellipse cx={16.6} cy={41} rx={5.2} ry={3.6} fill="#A56B38" />
      <ellipse cx={31.4} cy={41} rx={5.2} ry={3.6} fill="#A56B38" />
      <circle cx={16.6} cy={41.2} r={1.8} fill="#E9C7A0" />
      <circle cx={31.4} cy={41.2} r={1.8} fill="#E9C7A0" />
      <ellipse cx={12} cy={31} rx={4} ry={6.2} fill="#A56B38" transform="rotate(22 12 31)" />
      <ellipse cx={36} cy={31} rx={4} ry={6.2} fill="#A56B38" transform="rotate(-22 36 31)" />
      <ellipse cx={24} cy={33} rx={10.6} ry={9.6} fill="#B67A45" />
      <ellipse cx={24} cy={34.4} rx={6.2} ry={5.8} fill="#E9C7A0" />
      <circle cx={14} cy={10.6} r={5.2} fill="#B67A45" />
      <circle cx={34} cy={10.6} r={5.2} fill="#B67A45" />
      <circle cx={14} cy={10.8} r={2.5} fill="#E9C7A0" />
      <circle cx={34} cy={10.8} r={2.5} fill="#E9C7A0" />
      <circle cx={24} cy={17.6} r={11} fill="#C98A52" />
      <path d="M15.6 13 a9 9 0 0 1 6 -5" fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={2} strokeLinecap="round" />
      <ellipse cx={24} cy={21} rx={5} ry={3.9} fill="#F2DCC0" />
      <ellipse cx={24} cy={19.4} rx={2} ry={1.4} fill={INK} />
      <path d="M22 22 q2 1.8 4 0" fill="none" stroke={INK} strokeWidth={1.1} strokeLinecap="round" />
      <circle cx={19.4} cy={15.8} r={1.5} fill={INK} />
      <circle cx={28.6} cy={15.8} r={1.5} fill={INK} />
      <path d="M24 28.4 l-5.4 -3 v6 Z M24 28.4 l5.4 -3 v6 Z" fill="#E5484D" />
      <circle cx={24} cy={28.4} r={1.7} fill="#C7353B" />
    </>
  ),
  toy_basketball: (
    <>
      <ellipse cx={24} cy={43} rx={13} ry={2.4} fill="#000" opacity={0.18} />
      <circle cx={24} cy={24} r={18} fill="#F4803E" />
      <path d="M24 6 A18 18 0 0 1 24 42 A26 26 0 0 0 24 6 Z" fill="#D9641F" />
      <path d="M6 24 H42 M24 6 V42 M11.4 11.2 C19 18 19 30 11.4 36.8 M36.6 11.2 C29 18 29 30 36.6 36.8" fill="none" stroke={INK} strokeWidth={1.7} strokeLinecap="round" />
      <ellipse cx={17} cy={13} rx={5} ry={2.6} fill="#fff" opacity={0.45} transform="rotate(-28 17 13)" />
    </>
  ),
  toy_jump_rope: (
    <>
      <ellipse cx={24} cy={43} rx={15} ry={2.2} fill="#000" opacity={0.16} />
      <path d="M12 20 C0 46 48 46 36 20" fill="none" stroke="#FF4D6D" strokeWidth={3.2} strokeLinecap="round" />
      <path d="M12 20 C0 46 48 46 36 20" fill="none" stroke="#fff" strokeWidth={3.2} strokeDasharray="3 7" strokeOpacity={0.7} />
      {[
        [12, -16],
        [36, 16],
      ].map(([x, angle]) => (
        <g key={x} transform={`rotate(${angle} ${x} 20)`}>
          <rect x={x - 3.4} y={4} width={6.8} height={18} rx={3.4} fill="#3D7FF0" />
          <rect x={x - 3.4} y={4} width={6.8} height={5} rx={3.4} fill="#6BA1FF" />
          <rect x={x - 3.4} y={17} width={6.8} height={2.4} fill="#1E4FB3" />
        </g>
      ))}
    </>
  ),
  toy_kettlebell: (
    <>
      <ellipse cx={24} cy={44} rx={14} ry={2.4} fill="#000" opacity={0.18} />
      <path d="M15 20 C11 5 37 5 33 20" fill="none" stroke="#4A5262" strokeWidth={5} strokeLinecap="round" />
      <rect x={14} y={38} width={20} height={5} rx={2} fill="#1B1F27" />
      <circle cx={24} cy={28.6} r={14} fill="#2B303B" />
      <path d="M24 14.6 A14 14 0 0 1 24 42.6 A20 20 0 0 0 24 14.6 Z" fill="#1B1F27" />
      <path d="M10.4 31.6 H37.6" stroke="#C8FF3D" strokeWidth={4.4} />
      <path d="M13.6 23.6 a11 11 0 0 1 8 -6.6" fill="none" stroke="#fff" strokeOpacity={0.3} strokeWidth={2.6} strokeLinecap="round" />
    </>
  ),
  toy_hula_hoop: (
    <>
      <ellipse cx={24} cy={42} rx={18} ry={2.4} fill="#000" opacity={0.16} />
      <g transform="rotate(-14 24 24)">
        <ellipse cx={24} cy={24} rx={19} ry={12.6} fill="none" stroke="#FF4D6D" strokeWidth={5} />
        <ellipse cx={24} cy={24} rx={19} ry={12.6} fill="none" stroke="#FFD166" strokeWidth={5} strokeDasharray="9 13" />
        <ellipse cx={24} cy={24} rx={19} ry={12.6} fill="none" stroke="#3D7FF0" strokeWidth={5} strokeDasharray="5 39" strokeDashoffset={-12} />
        <path d="M7.4 18.6 C11 14 17 11.6 23 11.4" fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={1.6} strokeLinecap="round" />
      </g>
    </>
  ),
  toy_skateboard: (
    <>
      <ellipse cx={24} cy={41} rx={19} ry={2.4} fill="#000" opacity={0.16} />
      <g transform="rotate(-9 24 26)">
        <rect x={11} y={28} width={6} height={3.6} rx={1} fill="#8D97A8" />
        <rect x={31} y={28} width={6} height={3.6} rx={1} fill="#8D97A8" />
        <circle cx={14} cy={34} r={4.2} fill="#F7F7FA" />
        <circle cx={34} cy={34} r={4.2} fill="#F7F7FA" />
        <circle cx={14} cy={34} r={1.6} fill="#3D7FF0" />
        <circle cx={34} cy={34} r={1.6} fill="#3D7FF0" />
        <path d="M3 21 C3 19.4 5 19 7 20.6 C8 21.4 9 22 11 22 H37 C39 22 40 21.4 41 20.6 C43 19 45 19.4 45 21 C45 26 41.6 29 37 29 H11 C6.4 29 3 26 3 21 Z" fill="#FF6B2C" />
        <path d="M3.4 23 C4.6 26.6 7.4 29 11 29 H37 C40.6 29 43.4 26.6 44.6 23 C42 25.4 40 26 37 26 H11 C8 26 6 25.4 3.4 23 Z" fill="#D9501A" />
        <path d="M12 23.8 H36" stroke="#FFD166" strokeWidth={2} strokeLinecap="round" />
      </g>
    </>
  ),
  toy_punching_bag: (
    <>
      <ellipse cx={24} cy={45} rx={10} ry={2} fill="#000" opacity={0.16} />
      <path d="M24 1 V7 M24 6 L16.6 12.6 M24 6 L31.4 12.6" fill="none" stroke="#8D97A8" strokeWidth={1.8} strokeLinecap="round" />
      <rect x={14} y={11.6} width={20} height={31} rx={7} fill="#D7263D" />
      <path d="M28 11.6 C32 11.6 34 15 34 18.6 V35.6 C34 39.4 32 42.6 28 42.6 Z" fill="#B11A2F" />
      <rect x={14} y={18} width={20} height={3} fill="#2B303B" />
      <rect x={14} y={34} width={20} height={3} fill="#2B303B" />
      <rect x={15} y={10.6} width={18} height={4.4} rx={2.2} fill="#2B303B" />
      <path d="M18.4 23.6 V31.6" stroke="#fff" strokeOpacity={0.4} strokeWidth={2.4} strokeLinecap="round" />
    </>
  ),
  toy_trampoline: (
    <>
      <ellipse cx={24} cy={43} rx={20} ry={2.6} fill="#000" opacity={0.16} />
      <path d="M7 30 V40 M41 30 V40 M17 34 V43 M31 34 V43" stroke="#8D97A8" strokeWidth={2.6} strokeLinecap="round" />
      <ellipse cx={24} cy={30} rx={21} ry={8} fill="#2563D9" />
      <ellipse cx={24} cy={28} rx={21} ry={8} fill="#3D7FF0" />
      <ellipse cx={24} cy={28} rx={16} ry={5.6} fill="#2B303B" />
      <ellipse cx={24} cy={28} rx={18.4} ry={6.8} fill="none" stroke="#fff" strokeWidth={1.4} strokeDasharray="1.4 3.2" />
      <path d="M6 24.6 C9 21.6 15 20.2 21 20" fill="none" stroke="#fff" strokeOpacity={0.5} strokeWidth={1.6} strokeLinecap="round" />
      <path d={starPath(24, 10, 5.4, 2.3)} fill="#FFC53D" />
      <path d="M15 15 l-2.4 -3 M33 15 l2.4 -3" stroke="#FFC53D" strokeWidth={1.6} strokeLinecap="round" />
    </>
  ),
  toy_barbell: (
    <>
      <ellipse cx={24} cy={42} rx={20} ry={2.4} fill="#000" opacity={0.16} />
      <g transform="rotate(-14 24 24)">
        <rect x={1} y={22.6} width={46} height={2.8} rx={1.4} fill="#B9C1CD" />
        <rect x={1} y={22.6} width={46} height={1} rx={0.5} fill="#fff" opacity={0.6} />
        {[
          [5.4, 5, 26, '#E5484D'],
          [37.6, 5, 26, '#E5484D'],
          [11, 4, 20, '#3D7FF0'],
          [33, 4, 20, '#3D7FF0'],
          [15.6, 3, 14, '#FFC53D'],
          [29.4, 3, 14, '#FFC53D'],
        ].map(([x, w, h, color]) => (
          <g key={x as number}>
            <rect x={x as number} y={24 - (h as number) / 2} width={w as number} height={h as number} rx={1.8} fill={color as string} />
            <rect x={x as number} y={24 - (h as number) / 2} width={1.3} height={h as number} rx={0.6} fill="#fff" opacity={0.35} />
          </g>
        ))}
        <rect x={19.2} y={21} width={2} height={6} rx={0.8} fill="#5B6577" />
        <rect x={26.8} y={21} width={2} height={6} rx={0.8} fill="#5B6577" />
      </g>
    </>
  ),
  toy_golden_ball: (
    <>
      <ellipse cx={24} cy={43} rx={13} ry={2.4} fill="#000" opacity={0.18} />
      <circle cx={24} cy={24} r={18} fill="#FFC53D" />
      <path d="M24 6 A18 18 0 0 1 24 42 A26 26 0 0 0 24 6 Z" fill="#E0A200" />
      <path d="M24 16.4 l7 5 l-2.7 8.2 h-8.6 L17 21.4 Z" fill="#C98A00" />
      <path d="M24 16.4 V7 M31 21.4 l9 -3.2 M28.3 29.6 l5.6 7.6 M19.7 29.6 l-5.6 7.6 M17 21.4 l-9 -3.2" fill="none" stroke="#C98A00" strokeWidth={1.8} strokeLinecap="round" />
      <ellipse cx={16.6} cy={12.6} rx={5} ry={2.6} fill="#fff" opacity={0.6} transform="rotate(-28 16.6 12.6)" />
      <path d={starPath(39, 8, 4.6, 1.6)} fill="#fff" />
    </>
  ),

  /* ---------- Ubranka premium ---------- */
  wear_watch: (
    <>
      <ellipse cx={24} cy={44.6} rx={10} ry={1.8} fill="#000" opacity={0.16} />
      <rect x={17} y={3} width={14} height={41} rx={5} fill="#2B303B" />
      <path d="M22.6 6.6 h2.8 M22.6 40 h2.8" stroke="#5B6577" strokeWidth={1.6} strokeLinecap="round" />
      <rect x={38} y={20.6} width={2.6} height={6.4} rx={1.3} fill="#FF6B2C" />
      <rect x={9.6} y={12.6} width={28.8} height={22.8} rx={7.4} fill="#4A5262" />
      <rect x={12.4} y={15.4} width={23.2} height={17.2} rx={5} fill="#10131A" />
      <path d="M16 25 h4 l2 -4.6 l3.2 8.6 l2 -4 h4.8" fill="none" stroke="#C8FF3D" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13.6 19 C14.4 17.4 15.6 16.6 17.4 16.4" fill="none" stroke="#fff" strokeOpacity={0.4} strokeWidth={1.4} strokeLinecap="round" />
    </>
  ),
  wear_headphones: (
    <>
      <ellipse cx={24} cy={43} rx={17} ry={2.2} fill="#000" opacity={0.16} />
      <path d="M8.6 28 C8.6 3 39.4 3 39.4 28" fill="none" stroke="#2B303B" strokeWidth={4.6} strokeLinecap="round" />
      <path d="M11.6 22 C13 12.6 18 8.6 24 8.4" fill="none" stroke="#fff" strokeOpacity={0.3} strokeWidth={1.6} strokeLinecap="round" />
      <rect x={11} y={25} width={5} height={14} rx={2.5} fill="#2B303B" />
      <rect x={32} y={25} width={5} height={14} rx={2.5} fill="#2B303B" />
      <rect x={2.6} y={23} width={11} height={18} rx={5.4} fill="#FF6B2C" />
      <rect x={34.4} y={23} width={11} height={18} rx={5.4} fill="#FF6B2C" />
      <rect x={2.6} y={23} width={11} height={6.4} rx={5} fill="#FF935F" />
      <rect x={34.4} y={23} width={11} height={6.4} rx={5} fill="#FF935F" />
      <path d="M40 34 v3" stroke="#D9501A" strokeWidth={5} strokeLinecap="round" />
      <path d="M8 34 v3" stroke="#D9501A" strokeWidth={5} strokeLinecap="round" />
    </>
  ),
  wear_backpack: (
    <>
      <ellipse cx={24} cy={44} rx={15} ry={2.2} fill="#000" opacity={0.16} />
      <path d="M19 9 C19 2.6 29 2.6 29 9" fill="none" stroke="#2B303B" strokeWidth={3} strokeLinecap="round" />
      <rect x={4.6} y={17} width={6} height={18} rx={3} fill="#1E4FB3" />
      <rect x={37.4} y={17} width={6} height={18} rx={3} fill="#1E4FB3" />
      <rect x={9} y={8} width={30} height={35} rx={9} fill="#3D7FF0" />
      <path d="M30 8 C35 8 39 12 39 17 V34 C39 39 35 43 30 43 Z" fill="#2563D9" />
      <path d="M14 16 H34" stroke="#1E4FB3" strokeWidth={1.6} strokeLinecap="round" />
      <rect x={19.6} y={19} width={8.8} height={2.6} rx={1.3} fill="#C8FF3D" />
      <rect x={14} y={25.4} width={20} height={13} rx={4} fill="#6BA1FF" />
      <path d="M14 30 H34" stroke="#1E4FB3" strokeWidth={1.4} />
      <rect x={22.6} y={29} width={2.8} height={4} rx={1} fill="#F7F7FA" />
      <path d="M13 13 C14 11 16 10.4 18 10.2" fill="none" stroke="#fff" strokeOpacity={0.5} strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  wear_ski_goggles: (
    <>
      <ellipse cx={24} cy={39} rx={18} ry={2.2} fill="#000" opacity={0.14} />
      <rect x={1} y={18} width={46} height={10} rx={3} fill="#FF6B2C" />
      <path d="M1 21 H47 M1 25 H47" stroke="#fff" strokeOpacity={0.5} strokeWidth={1.2} />
      <path d="M8 13 H40 C43.6 13 45 16.6 45 21 C45 28.6 41 34 35 34 C30 34 27.6 29.6 24 29.6 C20.4 29.6 18 34 13 34 C7 34 3 28.6 3 21 C3 16.6 4.4 13 8 13 Z" fill="#F7F7FA" />
      <path d="M9.6 16.4 H38.4 C40.8 16.4 42 18.6 42 21.4 C42 26.8 39 30.8 35 30.8 C31 30.8 28 26.4 24 26.4 C20 26.4 17 30.8 13 30.8 C9 30.8 6 26.8 6 21.4 C6 18.6 7.2 16.4 9.6 16.4 Z" fill="#FF8A3D" />
      <path d="M6 22.6 C6.4 27.4 9.2 30.8 13 30.8 C17 30.8 20 26.4 24 26.4 C28 26.4 31 30.8 35 30.8 C38.8 30.8 41.6 27.4 42 22.6 C36 25.6 12 25.6 6 22.6 Z" fill="#E0457B" opacity={0.75} />
      <path d="M10.6 19 H19 L12.4 26.6 Z" fill="#fff" opacity={0.5} />
      <path d="M22 19 l-4.6 6" stroke="#fff" strokeOpacity={0.5} strokeWidth={1.8} strokeLinecap="round" />
    </>
  ),
  wear_football_boots: shoeGlyph({ upper: '#22252E', heel: '#C8FF3D', toe: '#171A21', stripe: '#C8FF3D', lace: '#fff', sole: '#C8FF3D', studs: '#8D97A8' }),
  wear_boxing_gloves: (
    <>
      <ellipse cx={24} cy={44} rx={18} ry={2.2} fill="#000" opacity={0.16} />
      {gloveGlyph(22, 3, true)}
      {gloveGlyph(1, 9)}
    </>
  ),
  wear_star_glasses: (
    <>
      <ellipse cx={24} cy={40} rx={18} ry={2.2} fill="#000" opacity={0.14} />
      <path d="M19 22 Q24 18.6 29 22" fill="none" stroke="#C98A00" strokeWidth={2.6} strokeLinecap="round" />
      {[12.6, 35.4].map(cx => (
        <g key={cx}>
          <path d={starPath(cx, 23, 12.4, 6.2)} fill="#FFC53D" stroke="#C98A00" strokeWidth={1.4} strokeLinejoin="round" />
          <path d={starPath(cx, 23, 8, 4)} fill="#FF4D8D" />
          <path d={`M${cx - 3} 19.4 l3.4 -1.6`} stroke="#fff" strokeOpacity={0.7} strokeWidth={1.6} strokeLinecap="round" />
        </g>
      ))}
    </>
  ),
  wear_wings: (
    <>
      <ellipse cx={24} cy={43} rx={17} ry={2.2} fill="#000" opacity={0.16} />
      {[undefined, 'matrix(-1 0 0 1 48 0)'].map(mirror => (
        <g key={mirror ?? 'l'} transform={mirror}>
          <path d="M23 15 C15 5 5 6 1.6 12 C5.6 13 8 15.4 9 19 C5 18.6 2.6 21 1.6 25 C6 25 9 27 10 30.6 C7 31 5.6 33.6 5.6 37 C13 39 21 33 23 23 Z" fill="#C9D6EC" />
          <path d="M23 15 C15.6 6.6 7 7.4 4 11 C7.4 12.4 9.6 14.6 10.6 18 C7 17.6 5 19.6 4 23 C8 23.2 10.6 25.4 11.6 29 C9 29.4 7.6 31.6 7.4 34.6 C14 35.6 20.6 31 22.6 23 Z" fill="#fff" />
          <path d="M20.6 18 C16 13.6 11 11.6 6.6 11.6 M20.6 23 C16 21 11 20.6 6.6 22.4 M20 27.4 C16 27 12.6 28.4 9.6 31.6" fill="none" stroke="#C9D6EC" strokeWidth={1.2} strokeLinecap="round" />
        </g>
      ))}
      <rect x={21.4} y={13} width={5.2} height={13} rx={2.6} fill="#FFC53D" />
    </>
  ),
  wear_gold_sneakers: shoeGlyph({ upper: '#FFC53D', heel: '#E0A200', toe: '#FFD970', stripe: '#fff', lace: '#8A5A00', sole: '#C98A00' }),
  wear_crown: (
    <>
      <ellipse cx={24} cy={42} rx={17} ry={2.4} fill="#000" opacity={0.16} />
      <path d="M7 37 L4 14 L14 23.4 L24 8 L34 23.4 L44 14 L41 37 Z" fill="#FFC53D" />
      <path d="M24 8 L34 23.4 L44 14 L41 37 H24 Z" fill="#E0A200" />
      <rect x={6.6} y={32} width={34.8} height={7.4} rx={2} fill="#C98A00" />
      <rect x={6.6} y={32} width={34.8} height={2} rx={1} fill="#FFD970" />
      <circle cx={24} cy={36} r={2.5} fill="#E5484D" />
      <circle cx={14} cy={36} r={2} fill="#3D7FF0" />
      <circle cx={34} cy={36} r={2} fill="#3D7FF0" />
      <circle cx={4} cy={14} r={2.6} fill="#FFD970" />
      <circle cx={24} cy={7.6} r={3} fill="#FFD970" />
      <circle cx={44} cy={14} r={2.6} fill="#FFD970" />
      <path d="M10 28 L8.4 18.6" stroke="#fff" strokeOpacity={0.55} strokeWidth={2} strokeLinecap="round" />
    </>
  ),
};

/** Zawartość ilustracji (pole 48×48) do osadzenia w innym SVG. */
export function ItemGlyph({ itemKey }: { itemKey: string }) {
  return (
    <>
      {GLYPHS[itemKey] ?? (
        <>
          <rect x={8} y={14} width={32} height={26} rx={5} fill="#C99A6B" />
          <path d="M8 22 H40 M24 14 V40" stroke="#8A5A32" strokeWidth={3} />
        </>
      )}
    </>
  );
}

export const hasItemArt = (itemKey: string) => itemKey in GLYPHS;

export function ItemArt({ itemKey, size = 44, className }: { itemKey: string; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={className} aria-hidden>
      <ItemGlyph itemKey={itemKey} />
    </svg>
  );
}

/** Moneta FitCoin — zamiast ikony z biblioteki, żeby saldo i ceny miały własny znak. */
export function CoinIcon({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden>
      <circle cx={12} cy={12.6} r={10} fill="#C98A00" />
      <circle cx={12} cy={11.4} r={10} fill="#FFC53D" />
      <circle cx={12} cy={11.4} r={7.2} fill="#FFD970" />
      <circle cx={12} cy={11.4} r={7.2} fill="none" stroke="#E0A200" strokeWidth={1} />
      <path d="M13.2 5.8 L8.6 12.2 H11.4 L10.6 17 L15.4 10.4 H12.4 Z" fill="#B77400" />
      <path d="M5.4 8.4 C6.6 5.8 9 4.2 11.6 4" fill="none" stroke="#fff" strokeOpacity={0.8} strokeWidth={1.4} strokeLinecap="round" />
    </svg>
  );
}

/** Stos monet do odsłonięcia łupu ze skrzyni. */
export function CoinStackArt({ size = 96 }: { size?: number }) {
  const coin = (x: number, y: number, key: string) => (
    <g key={key}>
      <ellipse cx={x} cy={y + 3.4} rx={13} ry={5.4} fill="#C98A00" />
      <ellipse cx={x} cy={y} rx={13} ry={5.4} fill="#FFC53D" />
      <ellipse cx={x} cy={y} rx={8.6} ry={3.2} fill="#FFD970" />
    </g>
  );
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden>
      <ellipse cx={24} cy={42} rx={19} ry={3} fill="#000" opacity={0.16} />
      {[36, 31, 26].map(y => coin(16, y, `a${y}`))}
      {[37, 32, 27, 22, 17].map(y => coin(32, y, `b${y}`))}
      <path d="M32 12 l1.4 3 l3.2 0.3 l-2.4 2.1 l0.7 3.1 l-2.9 -1.7 l-2.9 1.7 l0.7 -3.1 l-2.4 -2.1 l3.2 -0.3 Z" fill="#fff" opacity={0.9} />
    </svg>
  );
}
