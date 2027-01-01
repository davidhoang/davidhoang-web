const SVG_NS = 'http://www.w3.org/2000/svg';
const WIDTH = 1440;

type Point = [number, number];
type Random = () => number;

function randomSource(): Random {
  const seed = new Uint32Array(1);
  crypto.getRandomValues(seed);
  let state = seed[0];
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function range(random: Random, low: number, high: number): number {
  return low + random() * (high - low);
}

function round(value: number): string {
  return value.toFixed(1);
}

function element(tag: string, parent: SVGElement, attrs: Record<string, string | number> = {}): SVGElement {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  parent.append(node);
  return node;
}

function group(parent: SVGElement, className: string, filter?: string): SVGElement {
  return element('g', parent, { class: className, ...(filter ? { filter: `url(#${filter})` } : {}) });
}

function path(parent: SVGElement, d: string, className?: string): void {
  element('path', parent, { d, ...(className ? { class: className } : {}) });
}

function circle(parent: SVGElement, x: number, y: number, radius: number): void {
  element('circle', parent, { cx: round(x), cy: round(y), r: radius });
}

function linePoints(a: Point, b: Point, step = 13): Point[] {
  const count = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
  return Array.from({ length: count + 1 }, (_, index) => {
    const t = index / count;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  });
}

function cubicPoints(a: Point, b: Point, c: Point, d: Point, steps = 38): Point[] {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    const u = 1 - t;
    return [
      u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
      u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1],
    ];
  });
}

function inkTrace(points: Point[], random: Random, wobble = 2): string {
  let drift = 0;
  return points.map(([x, y], index) => {
    drift = drift * 0.55 + range(random, -wobble, wobble) * 0.45;
    const px = x + (index === 0 || index === points.length - 1 ? 0 : range(random, -0.8, 0.8));
    return `${index ? 'L' : 'M'}${round(px)} ${round(y + drift)}`;
  }).join(' ');
}

function roughLine(parent: SVGElement, a: Point, b: Point, random: Random, wobble = 1.5): void {
  path(parent, inkTrace(linePoints(a, b), random, wobble));
}

function routePoints(corners: Point[]): Point[] {
  return corners.flatMap((corner, index) => (
    index < corners.length - 1 ? linePoints(corner, corners[index + 1], 11).slice(0, -1) : [corner]
  ));
}

function markerBand(random: Random, from: number, to: number, center: (x: number) => number, width: number): string {
  const top: Point[] = [];
  const bottom: Point[] = [];
  for (let x = from; x <= to; x += 24) {
    top.push([x + range(random, -3, 3), center(x) - width / 2 + range(random, -3, 3)]);
    bottom.push([x + range(random, -3, 3), center(x) + width / 2 + range(random, -3, 3)]);
  }
  top.push([to + range(random, 3, 11), center(to) - width / 2 + range(random, -3, 3)]);
  bottom.push([to - range(random, 3, 11), center(to) + width / 2 + range(random, -3, 3)]);
  const points = [...top, ...bottom.reverse()];
  return points.map(([x, y], index) => `${index ? 'L' : 'M'}${round(x)} ${round(y)}`).join(' ') + ' Z';
}

function markerBlock(parent: SVGElement, x: number, y: number, width: number, height: number, random: Random, className: string): void {
  const skew = range(random, 4, 12);
  path(parent,
    `M${round(x - skew)} ${round(y + range(random, 0, 5))} ` +
    `L${round(x + width - skew)} ${round(y - range(random, 1, 7))} ` +
    `L${round(x + width + skew)} ${round(y + height - range(random, 0, 5))} ` +
    `L${round(x + skew)} ${round(y + height + range(random, 1, 7))} Z`,
    className,
  );
}

function inkBox(parent: SVGElement, x: number, y: number, width: number, height: number, random: Random): void {
  const corners: Point[] = [
    [x + range(random, -2, 2), y + range(random, -3, 1)],
    [x + width + range(random, -2, 3), y + range(random, -3, 1)],
    [x + width + range(random, -1, 3), y + height + range(random, -1, 3)],
    [x + range(random, -3, 1), y + height + range(random, -1, 3)],
  ];
  const outline = corners.flatMap((corner, index) => linePoints(corner, corners[(index + 1) % corners.length], 16).slice(0, -1));
  path(parent, inkTrace([...outline, corners[0]], random, 1.5));
  roughLine(parent, [x + 13, y + 17], [x + width * 0.73, y + 16], random, 1);
  roughLine(parent, [x + 13, y + 29], [x + width * 0.53, y + 28], random, 1);
}

function workIllustration(root: SVGElement, random: Random, kind: string): void {
  const peak = range(random, 370, 460);
  const trough = range(random, 810, 900);
  const rise = range(random, 1220, 1290);
  const phase = range(random, 0, 120);
  const wave = (x: number, index: number): number => {
    const base = [350, 388, 426][index];
    const first = [157, 126, 94][index] * Math.exp(-(((x - peak - index * 14) / (220 + index * 24)) ** 2));
    const middle = [39, 34, 29][index] * Math.exp(-(((x - trough + index * 13) / 190) ** 2));
    const last = [132, 99, 72][index] * Math.exp(-(((x - rise - index * 17) / 310) ** 2));
    return base - first + middle - last + 3 * Math.sin((x + phase + index * 80) / (130 + index * 20));
  };
  const sample = (index: number): Point[] => Array.from({ length: 117 }, (_, point) => {
    const x = -30 + point * (WIDTH + 60) / 116;
    return [x, wave(x, index)];
  });

  const marker = group(root, 'illustrated-page-hero__marker', `hero-marker-edge-${kind}`);
  path(marker, markerBand(random, -28, peak + 235, x => wave(x, 0) + 12, range(random, 28, 40)), 'illustrated-page-hero__marker-graphite');
  path(marker, markerBand(random, trough - 80, 1466, x => wave(x, 0) + 11, range(random, 27, 39)), 'illustrated-page-hero__marker-graphite');
  path(marker, markerBand(random, peak - 110, peak + 92, x => wave(x, 0) + 8, 12), 'illustrated-page-hero__marker-overlap');
  path(marker, markerBand(random, trough - 24, trough + 115, x => wave(x, 0) + 19, 11), 'illustrated-page-hero__marker-overlap');

  const boxes: Array<[number, number, number, number]> = [
    [range(random, 150, 205), range(random, 110, 145), range(random, 90, 110), 66],
    [range(random, 1120, 1180), range(random, 104, 137), range(random, 98, 119), 72],
    [range(random, 1060, 1110), range(random, 340, 365), range(random, 116, 140), 66],
  ];
  markerBlock(marker, boxes[0][0] - 12, boxes[0][1] + 24, boxes[0][2] + 14, 36, random, 'illustrated-page-hero__marker-yellow');
  markerBlock(marker, peak - 28, wave(peak, 0) - 14, 52, 35, random, 'illustrated-page-hero__marker-blue');
  markerBlock(marker, boxes[2][0] - 10, boxes[2][1] + 22, boxes[2][2] + 18, 36, random, 'illustrated-page-hero__marker-yellow');

  const construction = group(root, 'illustrated-page-hero__construction');
  for (const y of [105, 395, 300, 330]) roughLine(construction, [0, y + range(random, -5, 5)], [WIDTH, y + range(random, -5, 5)], random, 0.4);
  for (const x of [200, 350, 1090, 1240]) roughLine(construction, [x + range(random, -9, 9), 0], [x + range(random, -9, 9), 500], random, 0.4);

  const echo = group(root, 'illustrated-page-hero__ink-echo', `hero-ink-edge-${kind}`);
  const mainPoints = sample(0);
  for (const [start, end] of [[4, 18], [25, 40], [60, 74], [83, 103]]) {
    path(echo, inkTrace(mainPoints.slice(start, end).map(([x, y]) => [x, y + range(random, -4, 1)]), random, 2));
  }

  const ink = group(root, 'illustrated-page-hero__ink', `hero-ink-edge-${kind}`);
  const traces = [mainPoints, sample(1), sample(2)];
  for (const points of traces) path(ink, inkTrace(points, random, 2.5));
  for (const [x, y, width, height] of boxes) inkBox(ink, x, y, width, height, random);
  const nodes = [peak, trough, range(random, 1050, 1150)];
  for (const x of nodes) circle(ink, x, wave(x, 0), 9);

  path(root, inkTrace(mainPoints, random, 1), 'illustrated-page-hero__flow');
  const accent = group(root, 'illustrated-page-hero__accent');
  for (const x of nodes) circle(accent, x, wave(x, 0), 3.5);
}

function projectsIllustration(root: SVGElement, random: Random, kind: string): void {
  const leftTop: Point = [range(random, 305, 350), range(random, 175, 200)];
  const leftBottom: Point = [leftTop[0] + range(random, -14, 16), range(random, 345, 370)];
  const rightTop: Point = [range(random, 1080, 1125), range(random, 175, 200)];
  const rightBottom: Point = [rightTop[0] + range(random, -16, 14), range(random, 345, 370)];
  const boxes: Array<[number, number, number, number]> = [
    [leftTop[0] - range(random, 174, 205), leftTop[1] - 49, range(random, 121, 143), range(random, 86, 98)],
    [leftBottom[0] - 31, leftBottom[1] - 25, range(random, 122, 140), range(random, 82, 94)],
    [rightBottom[0] - 89, rightBottom[1] - 29, range(random, 120, 141), range(random, 83, 95)],
    [rightTop[0] + range(random, 76, 100), rightTop[1] - 52, range(random, 121, 145), range(random, 86, 98)],
  ];
  const smallLeft: [number, number, number, number] = [range(random, 585, 610), range(random, 368, 381), 46, 36];
  const smallRight: [number, number, number, number] = [range(random, 805, 825), range(random, 368, 381), 46, 36];

  const marker = group(root, 'illustrated-page-hero__marker', `hero-marker-edge-${kind}`);
  for (const [index, [x, y, width, height]] of boxes.entries()) {
    markerBlock(marker, x - 11, y + range(random, 11, 24), width + 14, height * range(random, 0.62, 0.84), random, 'illustrated-page-hero__marker-graphite');
    if (index === 0 || index === 2) markerBlock(marker, x + 7, y + height * 0.6, width * 0.74, 14, random, 'illustrated-page-hero__marker-overlap');
  }
  markerBlock(marker, leftTop[0] - 12, leftTop[1] - 17, 42, 42, random, 'illustrated-page-hero__marker-blue');
  markerBlock(marker, rightBottom[0] - 13, rightBottom[1] - 15, 42, 45, random, 'illustrated-page-hero__marker-blue');
  markerBlock(marker, smallLeft[0] - 9, smallLeft[1] + 7, smallRight[0] - smallLeft[0] + 68, 34, random, 'illustrated-page-hero__marker-yellow');

  const construction = group(root, 'illustrated-page-hero__construction');
  for (const y of [105, 395, 250, 370]) roughLine(construction, [0, y + range(random, -5, 5)], [WIDTH, y + range(random, -5, 5)], random, 0.4);
  for (const x of [200, 350, 1090, 1240]) roughLine(construction, [x + range(random, -8, 8), 0], [x + range(random, -8, 8), 500], random, 0.4);

  const leftCurve = cubicPoints([-20, 325], [130, 327], [178, leftTop[1]], leftTop);
  const rightCurve = cubicPoints(rightTop, [1240, rightTop[1]], [1290, 340], [1460, 340]);
  const leftLower = cubicPoints([-20, 420], [240, 425], [305, leftBottom[1]], leftBottom);
  const rightLower = cubicPoints(rightBottom, [1270, rightBottom[1]], [1325, 420], [1460, 420]);
  const echo = group(root, 'illustrated-page-hero__ink-echo', `hero-ink-edge-${kind}`);
  for (const points of [leftCurve.slice(3, 22), rightCurve.slice(14, 36), leftLower.slice(10, 30)]) {
    path(echo, inkTrace(points.map(([x, y]) => [x, y + range(random, -3, 3)]), random, 2));
  }

  const ink = group(root, 'illustrated-page-hero__ink', `hero-ink-edge-${kind}`);
  for (const points of [leftCurve, rightCurve, leftLower, rightLower]) path(ink, inkTrace(points, random, 2.4));
  for (const [a, b] of [
    [leftTop, [515, leftTop[1]]],
    [[925, rightTop[1]], rightTop],
    [leftTop, leftBottom],
    [rightTop, rightBottom],
    [leftBottom, [515, leftBottom[1]]],
    [[925, rightBottom[1]], rightBottom],
    [[smallLeft[0] + smallLeft[2], smallLeft[1] + 18], [smallRight[0], smallRight[1] + 18]],
  ] as Array<[Point, Point]>) roughLine(ink, a, b, random, 1.9);
  for (const [x, y, width, height] of [...boxes, smallLeft, smallRight]) inkBox(ink, x, y, width, height, random);
  for (const [x, y] of [leftTop, leftBottom, rightTop, rightBottom]) circle(ink, x, y, 7);

  for (const points of [leftCurve, rightCurve]) path(root, inkTrace(points, random, 1), 'illustrated-page-hero__flow');
  const accent = group(root, 'illustrated-page-hero__accent');
  for (const [x, y] of [leftTop, leftBottom, rightTop, rightBottom]) circle(accent, x, y, 3);
}

function workLedgerIllustration(root: SVGElement, random: Random, kind: string, inverted: boolean): void {
  const outerY = inverted ? range(random, 365, 385) : range(random, 145, 175);
  const centerY = inverted ? range(random, 115, 140) : range(random, 380, 410);
  const leftX = range(random, 385, 465);
  const rightX = range(random, 970, 1055);
  const corners: Point[] = [
    [-25, outerY + range(random, -7, 7)],
    [leftX - 20, outerY],
    [leftX, outerY + (centerY - outerY) * 0.19],
    [leftX + 8, centerY - (centerY - outerY) * 0.12],
    [leftX + 32, centerY],
    [rightX - 32, centerY + range(random, -5, 5)],
    [rightX - 8, centerY - (centerY - outerY) * 0.12],
    [rightX, outerY + (centerY - outerY) * 0.19],
    [rightX + 20, outerY],
    [1465, outerY + range(random, -7, 7)],
  ];
  const route = routePoints(corners);
  const marker = group(root, 'illustrated-page-hero__marker', `hero-marker-edge-${kind}`);
  path(marker, markerBand(random, -20, leftX - 20, () => outerY + 13, range(random, 32, 48)), 'illustrated-page-hero__marker-graphite');
  path(marker, markerBand(random, leftX + 80, rightX - 90, () => centerY + (inverted ? -10 : 11), range(random, 24, 34)), 'illustrated-page-hero__marker-graphite');
  path(marker, markerBand(random, rightX + 20, 1460, () => outerY + 12, range(random, 29, 40)), 'illustrated-page-hero__marker-graphite');
  markerBlock(marker, leftX - 43, outerY - 17, 78, 41, random, 'illustrated-page-hero__marker-blue');
  markerBlock(marker, rightX - 34, outerY - 20, 70, 41, random, 'illustrated-page-hero__marker-blue');

  const boxY = inverted ? 300 : 105;
  const boxes: Array<[number, number, number, number]> = [
    [range(random, 135, 195), boxY + range(random, -10, 12), range(random, 90, 118), 66],
    [range(random, 1150, 1195), boxY + range(random, -10, 12), range(random, 96, 118), 70],
    [range(random, 605, 650), centerY + (inverted ? 14 : -59), 49, 38],
    [range(random, 790, 835), centerY + (inverted ? 14 : -59), 49, 38],
  ];
  markerBlock(marker, boxes[0][0] - 8, boxes[0][1] + 22, boxes[0][2] + 16, 37, random, 'illustrated-page-hero__marker-yellow');
  markerBlock(marker, boxes[1][0] - 8, boxes[1][1] + 19, boxes[1][2] + 15, 39, random, 'illustrated-page-hero__marker-yellow');
  markerBlock(marker, boxes[2][0] - 9, boxes[2][1] + 10, boxes[3][0] - boxes[2][0] + 71, 30, random, 'illustrated-page-hero__marker-overlap');

  const construction = group(root, 'illustrated-page-hero__construction');
  for (const y of [96, 258, 404]) roughLine(construction, [0, y], [WIDTH, y + range(random, -4, 4)], random, 0.4);
  for (const x of [leftX, rightX]) roughLine(construction, [x, 0], [x + range(random, -6, 6), 500], random, 0.4);

  const echo = group(root, 'illustrated-page-hero__ink-echo', `hero-ink-edge-${kind}`);
  for (const [start, end] of [[4, 28], [55, 76], [99, 123]]) {
    path(echo, inkTrace(route.slice(start, end).map(([x, y]) => [x, y + range(random, -3, 3)]), random, 2));
  }
  const ink = group(root, 'illustrated-page-hero__ink', `hero-ink-edge-${kind}`);
  path(ink, inkTrace(route, random, 2.6));
  roughLine(ink, [-25, outerY + (inverted ? -43 : 47)], [leftX - 65, outerY + (inverted ? -40 : 49)], random, 2.5);
  roughLine(ink, [rightX + 68, outerY + (inverted ? -43 : 47)], [1465, outerY + (inverted ? -40 : 49)], random, 2.5);
  roughLine(ink, [boxes[2][0] + 49, boxes[2][1] + 20], [boxes[3][0], boxes[3][1] + 20], random, 2);
  for (const [x, y, width, height] of boxes) inkBox(ink, x, y, width, height, random);
  const nodes: Point[] = [[leftX - 20, outerY], [leftX + 32, centerY], [rightX - 32, centerY], [rightX + 20, outerY]];
  for (const [x, y] of nodes) circle(ink, x, y, 8);
  path(root, inkTrace(route, random, 1), 'illustrated-page-hero__flow');
  const accent = group(root, 'illustrated-page-hero__accent');
  for (const [x, y] of nodes) circle(accent, x, y, 3);
}

function projectsNotebookIllustration(root: SVGElement, random: Random, kind: string, lowLeft: boolean): void {
  const leftBase = lowLeft ? range(random, 280, 305) : range(random, 130, 155);
  const rightBase = lowLeft ? range(random, 125, 150) : range(random, 278, 305);
  const leftBoxes: Array<[number, number, number, number]> = [0, 1, 2].map(index => [
    105 + index * 47 + range(random, -12, 12),
    leftBase + index * 33 + range(random, -9, 9),
    range(random, 132, 155),
    range(random, 88, 103),
  ]);
  const rightBoxes: Array<[number, number, number, number]> = [0, 1, 2].map(index => [
    1075 + index * 48 + range(random, -12, 12),
    rightBase + index * 34 + range(random, -9, 9),
    range(random, 128, 153),
    range(random, 87, 103),
  ]);
  const centerLeft: [number, number, number, number] = [range(random, 612, 648), range(random, 376, 390), 48, 37];
  const centerRight: [number, number, number, number] = [range(random, 789, 824), range(random, 376, 390), 48, 37];
  const marker = group(root, 'illustrated-page-hero__marker', `hero-marker-edge-${kind}`);
  for (const [index, [x, y, width, height]] of [...leftBoxes, ...rightBoxes].entries()) {
    markerBlock(marker, x - 11, y + 15, width + 19, height * range(random, 0.64, 0.85), random,
      index % 3 === 1 ? 'illustrated-page-hero__marker-blue' : 'illustrated-page-hero__marker-graphite');
  }
  markerBlock(marker, centerLeft[0] - 15, centerLeft[1] + 12, centerRight[0] - centerLeft[0] + 83, 32, random,
    'illustrated-page-hero__marker-yellow');
  const construction = group(root, 'illustrated-page-hero__construction');
  for (const y of [100, 250, 395]) roughLine(construction, [0, y], [WIDTH, y + range(random, -5, 5)], random, 0.4);
  for (const x of [245, 1200]) roughLine(construction, [x, 0], [x + range(random, -9, 9), 500], random, 0.4);

  const ink = group(root, 'illustrated-page-hero__ink', `hero-ink-edge-${kind}`);
  for (const [x, y, width, height] of [...leftBoxes, ...rightBoxes, centerLeft, centerRight]) inkBox(ink, x, y, width, height, random);
  const leftOrigin: Point = [leftBoxes[2][0] + leftBoxes[2][2], leftBoxes[2][1] + 38];
  const rightOrigin: Point = [rightBoxes[0][0], rightBoxes[0][1] + 46];
  const leftRoute = routePoints([leftOrigin, [range(random, 445, 490), lowLeft ? 407 : 345], [centerLeft[0], centerLeft[1] + 18]]);
  const rightRoute = routePoints([[centerRight[0] + 48, centerRight[1] + 18], [range(random, 945, 990), lowLeft ? 345 : 407], rightOrigin]);
  path(ink, inkTrace(leftRoute, random, 2.6));
  path(ink, inkTrace(rightRoute, random, 2.6));
  roughLine(ink, [centerLeft[0] + 48, centerLeft[1] + 18], [centerRight[0], centerRight[1] + 18], random, 2);
  const echo = group(root, 'illustrated-page-hero__ink-echo', `hero-ink-edge-${kind}`);
  path(echo, inkTrace(leftRoute.slice(4, 22), random, 2.8));
  path(echo, inkTrace(rightRoute.slice(6, 25), random, 2.8));
  for (const [x, y] of [leftOrigin, rightOrigin]) circle(ink, x, y, 7);
  for (const points of [leftRoute, rightRoute]) path(root, inkTrace(points, random, 1), 'illustrated-page-hero__flow');
  const accent = group(root, 'illustrated-page-hero__accent');
  for (const [x, y] of [leftOrigin, rightOrigin]) circle(accent, x, y, 3);
}

function nextRecipe(kind: string, random: Random): number {
  const key = `illustrated-page-hero-recipe-${kind}`;
  let previous = -1;
  try {
    previous = Number(sessionStorage.getItem(key) ?? -1);
  } catch {
    // Private browsing can block storage; the drawing still renders.
  }
  const options = [0, 1, 2].filter(recipe => recipe !== previous);
  const recipe = options[Math.floor(random() * options.length)];
  try {
    sessionStorage.setItem(key, String(recipe));
  } catch {
    // Storage is optional for visual variety.
  }
  return recipe;
}

export function mountIllustratedPageHeroes(): void {
  for (const root of document.querySelectorAll<HTMLElement>('.illustrated-page-hero[data-kind]')) {
    if (root.dataset.generated) continue;
    const drawing = root.querySelector<SVGElement>('[data-illustration-drawing]');
    const kind = root.dataset.kind;
    if (!drawing || (kind !== 'work' && kind !== 'projects')) continue;
    root.dataset.generated = 'true';
    const random = randomSource();
    const recipe = nextRecipe(kind, random);
    root.dataset.recipe = String(recipe);
    if (kind === 'work') {
      if (recipe === 0) workIllustration(drawing, random, kind);
      else workLedgerIllustration(drawing, random, kind, recipe === 2);
    } else if (recipe === 0) {
      projectsIllustration(drawing, random, kind);
    } else {
      projectsNotebookIllustration(drawing, random, kind, recipe === 2);
    }
  }
}
