// Vector studies on a 460 × 400 grid. The outer edge of each drawing can
// bleed off the page. The inner edge is reserved for the live heading.
type Paint = 'ink' | 'paper' | 'accent' | 'tint' | 'hatch' | 'dots' | 'none';
type Layer = { d: string; fill: Paint; stroke: Paint; width: number };
type Motion = { transform?: string; origin?: string; opacity?: number };
type Drawing = (Layer | { motion: Motion; paths: Layer[] })[];

// Keep the strokes and fills of a moving object on one SVG transform.
const move = (motion: Motion, ...paths: Layer[]) => ({ motion, paths });

const shape = (d: string, fill: Paint = 'ink', width = 0, stroke: Paint = 'ink'): Layer => ({
  d,
  fill,
  width,
  stroke: width ? stroke : 'none',
});
const line = (d: string, width = 2, stroke: Paint = 'ink') => shape(d, 'none', width, stroke);
const series = (count: number, draw: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => draw(i)).join('');
const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h-${w}Z`;
const point = (x: number, y: number, r: number, angle: number) =>
  `${Math.round(x + r * Math.cos(angle))} ${Math.round(y + r * Math.sin(angle))}`;
const rays = (x: number, y: number, inner: number, outer: number, count: number) =>
  series(count, (i) => {
    const angle = (2 * Math.PI * i) / count;
    return `M${point(x, y, inner, angle)}L${point(x, y, outer, angle)}`;
  });

// A control point becomes a responsive grid.
const bezier = [
  shape(circle(178, 192, 124), 'accent'),
  shape(circle(92, 273, 99), 'dots'),
  line(
    series(13, (i) => `M-24 ${111 + i * 18}C109 ${387 - i * 3} 177 ${47 + i * 15} 338 143`),
    2.5,
  ),
  line('M177 47L413 188', 1.5),
  shape(circle(177, 47, 6) + circle(413, 188, 6)),
  shape(rect(327, 132, 22, 22), 'paper', 3),
  move({ transform: 'translate(9px, 12px)' }, shape('M340 150L415 207L374 210L355 248Z', 'ink', 5, 'paper')),
];
const layout = [
  shape(rect(156, 56, 318, 201), 'hatch'),
  shape(rect(111, 97, 320, 205), 'paper', 3),
  shape(rect(111, 97, 320, 31)),
  shape(
    series(3, (i) => circle(129 + i * 13, 112, 3)),
    'paper',
  ),
  shape(rect(133, 148, 115, 132), 'accent'),
  shape('M133 280V231L194 170L248 224V280Z'),
  move({ transform: 'translate(5px, -8px)' }, shape(circle(224, 179, 13), 'paper')),
  shape('M266 148h132v14H266ZM266 176h93v14H266Z'),
  line('M266 217H405M266 230H405M266 243H350'),
  shape(rect(54, 201, 93, 157), 'paper', 3),
  shape(rect(66, 219, 69, 61), 'dots'),
  shape(rect(66, 290, 68, 9) + rect(66, 309, 41, 9) + circle(101, 341, 6)),
];

// Identity and place. The monogram is built from a half-circle and three bars.
const monogram = [
  move({ transform: 'translateY(-9px)' }, shape(circle(113, 186, 137), 'accent')),
  shape(rect(0, 229, 145, 116), 'dots'),
  shape('M87 87H146A111 111 0 0 1 146 309H87Z'),
  shape('M144 143A55 55 0 0 1 144 253Z', 'paper'),
  shape('M268 87H319V172H359V87H410V309H359V223H319V309H268Z', 'hatch'),
];
const globe = [
  shape(circle(305, 200, 147), 'tint'),
  line(
    circle(305, 200, 147) +
      series(5, (i) => {
        const r = (i + 1) * 25;
        return `M305 53a${r} 147 0 0 1 0 294a${r} 147 0 0 1 0 -294`;
      }),
  ),
  line(
    series(7, (i) => {
      const w = Math.round(Math.sqrt(147 ** 2 - ((i - 3) * 36) ** 2));
      return `M${305 - w} ${92 + i * 36}h${2 * w}`;
    }),
  ),
  shape(circle(165, 136, 68), 'accent'),
  line('M47 326L485 76', 4),
  move({ transform: 'translate(14px, -8px)' }, shape(circle(171, 255, 16) + circle(403, 123, 9))),
];
const desert = [
  move({ transform: 'translate(7px, -12px)' }, shape(circle(147, 161, 120), 'accent')),
  shape('M-15 313L165 133L343 313Z', 'hatch'),
  shape('M-10 300L87 203L184 300Z'),
  shape('M146 312L288 170L430 312Z'),
  shape('M288 170V312H430Z', 'tint'),
  line('M-10 325H402M-10 337H283M-10 349H155'),
];
const bridge = [
  shape(circle(354, 212, 131), 'dots'),
  shape('M66 270H486V286H66ZM161 99H181V323H161ZM321 99H341V323H321Z'),
  line('M65 270L171 99Q251 385 331 99Q390 239 485 262', 4),
  line(
    series(9, (i) => {
      const t = (i + 1) / 10;
      return `M${171 + t * 160} 270V${Math.round(99 + 572 * t * (1 - t))}`;
    }),
  ),
  move({ transform: 'translateY(10px)' }, shape(circle(250, 126, 42), 'accent')),
  line('M31 323H490M105 336H490M189 349H490'),
];
const aperture = [
  shape(circle(197, 202, 160), 'tint'),
  shape(circle(197, 202, 138), 'paper', 3),
  move(
    { transform: 'rotate(7deg)', origin: '197px 202px' },
    ...Array.from({ length: 6 }, (_, i) => {
      const at = (r: number, degrees: number) => point(197, 202, r, ((60 * i + degrees) * Math.PI) / 180);
      return shape(
        `M${at(131, 0)}A131 131 0 0 1 ${at(131, 60)}L${at(54, 120)}L${at(54, 60)}Z`,
        (['ink', 'hatch', 'ink', 'tint', 'ink', 'accent'] as const)[i],
      );
    }),
  ),
  shape(circle(197, 202, 31), 'accent'),
  line('M19 115V43H91M304 359H376V287', 3),
];
const landscape = [
  shape(rect(89, 84, 354, 236), 'tint'),
  move({ transform: 'translate(-10px, -7px)' }, shape(circle(319, 158, 47), 'accent')),
  shape('M89 286L226 149L397 320H89Z', 'hatch'),
  shape('M171 320L335 209L443 275V320Z'),
  line('M62 138V57H143M470 294V347H389M62 267V347H143M470 138V57H389', 3),
];

// Broadcast, conversation and distribution.
const waveform = [
  shape(circle(146, 215, 115), 'accent'),
  ...[0.92, 1.06, 0.96].map((scale, offset) =>
    move(
      { transform: `scaleY(${scale})`, origin: '0 209px' },
      shape(
        series(31, (i) => {
          if (i % 3 !== offset) return '';
          const amplitude = Math.round(12 + Math.abs(Math.sin(i * 0.42)) * (68 + 69 * Math.sin(i * 0.31)));
          return rect(i * 13 - 3, 209 - amplitude, 7, amplitude * 2);
        }),
      ),
    ),
  ),
  line('M-9 209H415', 1),
  shape(circle(349, 77, 25), 'dots'),
];
const broadcast = [
  shape('M130 213L402 55V353Z', 'accent'),
  shape(circle(154, 212, 93)),
  shape('M130 167V257L202 212Z', 'paper'),
  move(
    { transform: 'translateX(9px)', opacity: 0.75 },
    line(
      series(
        9,
        (i) => `M${242 + i * 16} ${150 - i * 13}Q${292 + i * 22} 212 ${242 + i * 16} ${274 + i * 13}`,
      ),
      3,
    ),
  ),
];
const pages = [
  shape(rect(-20, 59, 214, 212), 'dots'),
  move(
    { transform: 'translate(-7px, -6px)' },
    line(series(6, (i) => rect(58 + i * 14, 62 + i * 11, 191, 225))),
  ),
  shape(rect(142, 128, 191, 225), 'paper', 3),
  shape(rect(160, 147, 155, 29)),
  shape(rect(160, 190, 72, 82), 'accent'),
  shape(rect(160, 190, 72, 82), 'hatch'),
  line(series(6, (i) => `M246 ${193 + i * 13}h69`) + 'M160 291H315M160 307H315M160 323H248', 3),
];
const plane = [
  shape(circle(290, 201, 139), 'dots'),
  line(series(4, (i) => `M${35 + i * 17} ${343 + i * 9}l${90 - i * 11} -${76 - i * 9}`)),
  move(
    { transform: 'translate(10px, -8px)' },
    shape('M35 174L411 49L285 336L191 233L141 290V207Z'),
    shape('M35 174L411 49L141 207Z', 'accent'),
    shape('M141 207L411 49L165 223L141 290Z', 'paper'),
    shape('M165 223L411 49L200 249Z', 'tint'),
  ),
];
const dialogue = [
  shape('M-24 79H245V220H164L107 277V220H-24Z'),
  shape(
    series(3, (i) => circle(115 + i * 41, 143, 12)),
    'paper',
  ),
  move(
    { transform: 'translateY(-9px)' },
    shape('M185 167H401V302H358V356L304 302H185Z', 'accent', 3),
    line('M213 210H367M213 236H367M213 262H305', 4),
  ),
];
const exchange = [
  shape(circle(287, 213, 137), 'tint'),
  line(
    series(10, (i) => `M66 ${94 + i * 16}C252 ${94 + i * 16} 204 ${323 - i * 16} 438 ${323 - i * 16}`),
    2.5,
  ),
  shape(circle(108, 99, 45), 'accent'),
  move({ transform: 'translateX(11px)' }, shape('M63 290H169V268L232 312L169 356V334H63Z')),
  move({ transform: 'translateX(-11px)' }, shape('M446 110H346V132L283 88L346 44V66H446Z')),
];
// A field notebook, germination and compounding growth.
const notebook = [
  shape(rect(35, 91, 221, 263), 'hatch'),
  shape(rect(89, 50, 222, 265), 'paper', 3),
  line(
    series(9, (i) => `M70 ${77 + i * 26}h44`),
    7,
  ),
  shape(rect(133, 87, 141, 47), 'accent'),
  line(series(5, (i) => `M133 ${161 + i * 22}h${i === 4 ? 78 : 139}`)),
  move(
    { transform: 'translate(12px, -3px)' },
    shape('M216 337L239 286L384 141L413 170L268 315Z'),
    line('M236 287L268 318M366 159L395 188', 4, 'paper'),
  ),
];
const leaves = [
  shape(circle(285, 207, 143), 'tint'),
  shape('M239 325V186A144 144 0 0 1 383 42A144 144 0 0 1 239 186Z'),
  move(
    { transform: 'rotate(3deg)', origin: '239px 268px' },
    shape('M239 268A164 164 0 0 1 75 104A164 164 0 0 1 239 268Z', 'accent'),
    line('M239 268L106 135', 3),
  ),
  shape('M239 325A154 154 0 0 1 393 171A154 154 0 0 1 239 325Z', 'hatch'),
  line('M239 347V186L355 70M105 348H390', 3),
  shape(circle(237, 81, 24)),
];
const steps = [
  shape(circle(153, 133, 86), 'accent'),
  shape(rect(18, 261, 78, 74) + rect(114, 216, 78, 119), 'dots'),
  shape(rect(210, 159, 78, 176), 'hatch'),
  shape(rect(306, 93, 78, 242)),
  move({ transform: 'translate(-9px, 9px)' }, line('M-16 287L237 34M175 34H237V96', 5)),
];

// Visual systems, code and connections.
const modules = [
  shape(rect(51, 59, 144, 144)),
  move({ transform: 'scale(.92)', origin: '272px 131px' }, shape(circle(272, 131, 72), 'accent')),
  shape('M51 351L195 207V351Z', 'hatch'),
  shape(rect(200, 207, 144, 144), 'dots'),
  line('M17 59H376M17 351H376M51 31V375M344 31V375', 1),
  shape(
    series(4, (i) => rect(i % 2 ? 338 : 45, i < 2 ? 53 : 345, 12, 12)),
    'paper',
    2,
  ),
];
const layers = [
  shape('M72 270L244 190L416 270L244 350Z'),
  shape('M72 207L244 127L416 207L244 287Z', 'paper', 3),
  shape('M72 207L244 127L416 207L244 287Z', 'hatch'),
  move(
    { transform: 'translateY(-10px)' },
    shape('M72 144L244 64L416 144L244 224Z', 'accent', 3),
    line('M244 64V224M72 144H416', 1.5),
    shape('M164 144L244 107L324 144L244 181Z'),
  ),
];
const terminal = [
  shape(rect(-1, 55, 281, 232), 'hatch'),
  shape(rect(51, 98, 320, 236)),
  shape(
    series(3, (i) => circle(74 + i * 18, 122, 5)),
    'paper',
  ),
  line('M51 148H371M98 182L149 225L98 268', 7, 'paper'),
  move({ opacity: 0.35 }, shape(rect(169, 260, 88, 12), 'accent')),
  shape(rect(308, 169, 106, 106), 'accent'),
  shape('M341 191L394 222L341 253Z'),
];
const pixels = [
  shape(circle(261, 202, 149), 'dots'),
  shape('M107 95H226V53H398V221H354V101H226V142H107Z'),
  shape(series(7, (i) => rect(61 + 30 * i, 302 - i * 30, 30, 30))),
  move({ transform: 'translate(8px, -8px)' }, shape(rect(152, 122, 83, 83), 'accent')),
  shape(rect(240, 209, 84, 84), 'hatch'),
  shape(rect(325, 294, 49, 49) + rect(102, 84, 31, 31)),
];
const graph = [
  shape(circle(93, 185, 118), 'dots'),
  line('M-26 150L110 263L170 63L358 110L313 301L110 263L358 110M170 63L313 301M-26 150L170 63', 3),
  shape(circle(110, 263, 47) + circle(358, 110, 27)),
  shape(circle(170, 63, 23) + circle(313, 301, 44), 'paper', 3),
  move({ transform: 'scale(1.09)', origin: '237px 182px' }, shape(circle(237, 182, 61), 'accent')),
  shape(circle(237, 182, 20) + circle(313, 301, 10)),
];
const pulse = [
  shape(circle(188, 203, 150), 'accent'),
  shape('M188 53A150 150 0 0 1 188 353Z', 'hatch'),
  move(
    { transform: 'scaleY(.92)', origin: '0 204px' },
    line('M-25 204H85L114 158L151 259L206 79L255 309L300 204H417', 21, 'paper'),
    line('M-25 204H85L114 158L151 259L206 79L255 309L300 204H417', 7),
  ),
];
const care = [
  shape(circle(338, 194, 137), 'dots'),
  shape('M167 66H267V153H354V253H267V340H167V253H80V153H167Z'),
  move({ transform: 'scale(1.08)', origin: '216px 203px' }, shape(circle(216, 203, 47), 'accent')),
  line('M193 203H239M216 180V226', 4),
  line('M376 117H455M415 78V156', 3),
];
const compass = [
  shape(circle(206, 202, 144), 'tint'),
  line(rays(206, 202, 124, 144, 60), 2.5),
  move(
    { transform: 'rotate(5deg)', origin: '206px 202px' },
    shape('M92 316L170 166L320 88L242 238Z'),
    shape('M92 316L170 166L242 238Z', 'accent'),
    shape(circle(206, 202, 14), 'paper'),
    line('M45 363L89 319M322 86L375 33', 1),
  ),
];
const peak = [
  move({ transform: 'translate(-8px, -6px)' }, shape(circle(362, 156, 103), 'accent')),
  shape('M51 325L235 65L419 325Z'),
  shape('M235 65V325H419Z', 'paper'),
  shape('M235 65V325H419Z', 'hatch'),
  shape('M282 325L419 176L556 325Z'),
  line('M30 337H482M132 349H430'),
];
const lens = [
  shape(circle(209, 207, 142), 'accent'),
  move(
    { transform: 'rotate(4deg)', origin: '210px 208px' },
    line(
      series(18, (i) => `M${72 + i * 15} 78L${344 - i * 15} 338`),
      3,
    ),
  ),
  line(
    series(18, (i) => `M77 ${78 + i * 15}L343 ${338 - i * 15}`),
    2,
  ),
  shape(circle(210, 208, 24), 'paper', 3),
];
const spectrum = [
  shape('M87 314L230 67L373 314Z', 'tint', 3),
  line('M28 163L155 199L294 178', 5),
  move(
    { transform: 'rotate(-5deg)', origin: '294px 178px' },
    shape('M294 178L465 124V293Z', 'accent'),
    line(
      series(9, (i) => `M294 178L470 ${124 + i * 21}`),
      2.5,
    ),
  ),
  shape(circle(156, 199, 12) + circle(294, 178, 12)),
];
const ruler = [
  shape(circle(116, 201, 120), 'accent'),
  move(
    { transform: 'translate(8px, -8px)' },
    shape('M68 311L310 69L363 122L121 364Z'),
    line(
      series(21, (i) => `M${79 + 11 * i} ${300 - 11 * i}l${i % 5 ? '12 12' : '25 25'}`),
      3,
      'paper',
    ),
  ),
  shape('M208 310L378 140V310Z', 'hatch'),
  line('M60 68H224M63 65V229', 3),
  shape(rect(55, 60, 16, 16), 'paper', 3),
];
const swatches = [
  shape('M66 213L320 67L369 153L115 299Z', 'dots', 3),
  move(
    { transform: 'rotate(4deg)', origin: '111px 263px' },
    shape('M66 213L248 31L318 101L136 283Z', 'paper', 3),
    shape('M248 31L318 101L253 166L183 96Z', 'accent'),
    shape('M181 98L251 168L186 233L116 163Z', 'hatch'),
  ),
  shape(rect(66, 213, 311, 99), 'paper', 3),
  shape(rect(173, 213, 68, 99), 'tint'),
  shape(rect(241, 213, 68, 99), 'hatch'),
  shape(rect(309, 213, 68, 99) + circle(111, 263, 14)),
];
const timeline = [
  shape(circle(95, 190, 122), 'dots'),
  shape(rect(115, 90, 195, 72), 'accent'),
  line('M-24 125H218V278H410M115 64V313M304 199V354', 3),
  shape(circle(115, 125, 26) + circle(304, 278, 26)),
  move({ transform: 'translateY(15px)' }, shape(rect(191, 191, 54, 54), 'paper', 3)),
  shape(rect(0, 244, 170, 68), 'hatch'),
];
const bookmark = [
  shape(circle(345, 202, 140), 'dots'),
  shape(rect(118, 61, 210, 279), 'paper', 3),
  shape(rect(118, 61, 38, 279)),
  move(
    { transform: 'scaleY(1.06)', origin: '0 61px' },
    shape('M202 61H292V261L247 213L202 261Z', 'accent', 3),
  ),
  line('M96 61V340M76 61V340M56 61V340', 3),
];

export const heroGraphics = {
  about: [monogram, globe],
  advising: [dialogue, exchange],
  blogroll: [pages, bookmark],
  'design-resources': [ruler, swatches],
  featured: [waveform, broadcast],
  investing: [steps, leaves],
  labs: [lens, spectrum],
  newsletter: [pages, plane],
  notes: [notebook, leaves],
  'ai-interface-systems': [terminal, exchange],
  'design-systems-thinking': [modules, layout],
  now: [desert, bridge],
  photos: [aperture, landscape],
  thesis: [compass, peak],
  works: [timeline, layers],
  atlassian: [graph, layers],
  replit: [terminal, pixels],
  webflow: [bezier, layout],
  'one-medical': [pulse, care],
} satisfies Record<string, [Drawing, Drawing]>;

export type GraphicKind = keyof typeof heroGraphics;
