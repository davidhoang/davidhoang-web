import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  BackSide, BufferGeometry, Color, DataTexture, DoubleSide, Float32BufferAttribute,
  Group, LinearFilter, LinearMipmapLinearFilter, MathUtils, Mesh, PerspectiveCamera,
  RepeatWrapping, ShaderMaterial, Vector2, Vector3,
} from 'three';
import { ISLAND_ORDER, ISLAND_POSITIONS } from './archipelagoWorld';

export { ISLAND_POSITIONS } from './archipelagoWorld';

type Point = { x: number; z: number };
type DirectionControls = { forward: boolean; backward: boolean; left: boolean; right: boolean };

type Props = {
  destinationId: string | null;
  activeId: string | null;
  viewMode: 'follow' | 'map';
  controls: DirectionControls;
  onSelect: (id: string) => void;
  onArrive: (id: string) => void;
  onManual?: () => void;
  onPosition?: (x: number, z: number) => void;
};

const START: Point = { x: -77, z: 13 };
const ARRIVAL_RADIUS = 10.8;
const DOCK_RADIUS = 10;
const OBSTACLE_RADIUS = 8.4;
const ROUTE_RING_RADIUS = 11.6;
const WORLD_BOUNDS = { x: 88, z: 45 };
const islandCenters = ISLAND_ORDER.map((id) => ISLAND_POSITIONS[id]);
const START_HEADING = Math.atan2(
  ISLAND_POSITIONS.exacttarget.x - START.x,
  START.z - ISLAND_POSITIONS.exacttarget.z,
);
/** A visibility graph keeps long auto voyages on water, around every island. */
function clearWaterBetween(a: Point, b: Point) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSquared = dx * dx + dz * dz;
  for (const center of islandCenters) {
    const projection = lengthSquared === 0
      ? 0
      : MathUtils.clamp(((center.x - a.x) * dx + (center.z - a.z) * dz) / lengthSquared, 0, 1);
    const px = a.x + projection * dx;
    const pz = a.z + projection * dz;
    if (Math.hypot(px - center.x, pz - center.z) < OBSTACLE_RADIUS) return false;
  }
  return true;
}

function planWaterRoute(from: Point, destinationId: string): Point[] {
  const destination = ISLAND_POSITIONS[destinationId];
  if (!destination) return [];
  const approachAngle = Math.atan2(from.z - destination.z, from.x - destination.x);
  const dock = {
    x: destination.x + Math.cos(approachAngle) * DOCK_RADIUS,
    z: destination.z + Math.sin(approachAngle) * DOCK_RADIUS,
  };
  const points: Point[] = [from, dock];
  for (const center of islandCenters) {
    for (let step = 0; step < 12; step += 1) {
      const angle = step * Math.PI / 6;
      points.push({
        x: center.x + Math.cos(angle) * ROUTE_RING_RADIUS,
        z: center.z + Math.sin(angle) * ROUTE_RING_RADIUS,
      });
    }
  }

  const distance = points.map(() => Infinity);
  const previous = points.map(() => -1);
  const visited = points.map(() => false);
  distance[0] = 0;
  for (let step = 0; step < points.length; step += 1) {
    let current = -1;
    for (let index = 0; index < points.length; index += 1) {
      if (!visited[index] && (current === -1 || distance[index] < distance[current])) current = index;
    }
    if (current === -1 || !Number.isFinite(distance[current]) || current === 1) break;
    visited[current] = true;
    for (let next = 1; next < points.length; next += 1) {
      if (visited[next] || !clearWaterBetween(points[current], points[next])) continue;
      const cost = Math.hypot(points[next].x - points[current].x, points[next].z - points[current].z);
      if (distance[current] + cost < distance[next]) {
        distance[next] = distance[current] + cost;
        previous[next] = current;
      }
    }
  }

  if (!Number.isFinite(distance[1])) return [dock];
  const route: Point[] = [];
  for (let index = 1; index > 0; index = previous[index]) {
    route.unshift(points[index]);
    if (previous[index] < 0) break;
  }
  return route;
}

const routeMarks: Point[] = ISLAND_ORDER.slice(1).flatMap((id, index) => {
  const from = ISLAND_POSITIONS[ISLAND_ORDER[index]];
  const to = ISLAND_POSITIONS[id];
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const count = Math.floor(distance / 3.2);
  return Array.from({ length: count - 1 }, (_, step) => {
    const t = (step + 1) / count;
    return { x: MathUtils.lerp(from.x, to.x, t), z: MathUtils.lerp(from.z, to.z, t) };
  });
});

function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A small, tileable, mipmapped noise field keeps distant ripples from aliasing.
function makeNoise() {
  const random = randomSequence(193);
  const data = Uint8Array.from({ length: 256 * 256 * 4 }, () => random() * 256);
  const texture = new DataTexture(data, 256, 256);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

const worldVertex = `
  varying vec3 world;
  void main() {
    world = (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }
`;

const skyFragment = `
  varying vec3 world;
  uniform sampler2D field;
  float cloud(vec2 p) {
    return texture2D(field,p/256.).r;
  }
  void main() {
    vec3 ray = normalize(world-cameraPosition);
    float h = max(ray.y,0.);
    vec3 sky = mix(vec3(.86,.95,.97),vec3(.13,.56,.86),1.-exp(-5.3*h));
    vec2 uv = ray.xz/(h+.04)*.85;
    float vapor = cloud(uv)*.49 + cloud(uv*2.13)*.26 + cloud(uv*4.42)*.15
                + cloud(uv*9.13)*.07 + cloud(uv*18.)*.03;
    sky = mix(sky,vec3(1.,.99,.96),smoothstep(.54,.74,vapor)*smoothstep(0.,.11,h)*.88);
    gl_FragColor = vec4(sky,1.);
  }
`;

const seaFragment = `
  varying vec3 world;
  uniform sampler2D field;
  uniform float time;
  uniform vec2 centers[7];
  uniform vec2 launch;
  uniform float chart;
  void main() {
    vec2 p = world.xz;
    vec3 eye = cameraPosition-world;
    float range = length(eye);
    eye /= range;
    vec2 wind = vec2(.52,-.31)*time;
    vec2 swell = texture2D(field,(p*.9+wind)/256.).rg-.5;
    vec2 wave = texture2D(field,(p*vec2(3.,5.)-wind*1.8+swell)/256.).gb-.5;
    vec2 chop = texture2D(field,(p*vec2(8.,15.)+wind*2.5+wave)/256.).br-.5;
    vec2 ripple = swell*.38 + wave*.52 + chop*.36;
    vec2 dir = normalize(eye.xz+vec2(.00001));
    float shore = 100.;
    float reflection = 0.;
    float surf = 0.;
    for(int i=0; i<7; ++i) {
      vec2 d = p-centers[i];
      shore = min(shore,length(d));
      if (length(d) < 9.) {
        // Match the beach profile from growIsland, breaking the foam into short strands.
        float a = atan(d.y,d.x);
        float seed = float(i+1);
        float edge = 7.42 + .47*sin(3.*a+seed) + .36*cos(5.*a-seed) + .13*sin(11.*a);
        edge += .19*sin(4.*a+seed) + .15 + .13*sin(time+2.*a);
        surf = (1.-smoothstep(.01,.21,abs(length(d)-edge+ripple.x*.22))) * (.65+wave.y);
      }
      float depth = dot(d,dir);
      float across = abs(dot(d,vec2(-dir.y,dir.x))+ripple.x*3.);
      reflection = max(reflection,(1.-smoothstep(3.6,7.,across))*step(0.,depth)
                   *(1.-smoothstep(6.,14.,depth+ripple.y*9.)));
    }
    float reef = texture2D(field,p/730.).r;
    float shallow = 1.-smoothstep(6.,15.,shore+reef*3.+swell.x*.6);
    vec3 water = mix(vec3(.01,.47,.62),vec3(.03,.78,.77),reef);
    water = mix(water,vec3(.42,.92,.81),shallow);
    water += .09*ripple.x + .05*wave.y;
    float horizon = 1.-smoothstep(.01,.38,eye.y+ripple.y*.21);
    water = mix(water,vec3(.62,.86,.94),horizon*.72);
    water = mix(water,vec3(.02,.38,.34),reflection*.67*(1.-chart));
    float sparkle = smoothstep(.31,.51,dot(ripple,vec2(.55,.83)));
    water += vec3(.84,.79,.66)*sparkle*(1.-chart);
    water = mix(water,vec3(.55,.81,.89),smoothstep(20.,140.,range)*(1.-chart));
    water = mix(water,vec3(.94,1.,.95),surf);
    water *= 1.-.34*(1.-smoothstep(.5,1.65,length(p-launch)));
    gl_FragColor = vec4(water,1.);
  }
`;

function Sea({ boatRef, reducedMotion }: { boatRef: RefObject<Group | null>; reducedMotion: boolean }) {
  const sky = useRef<Mesh>(null);
  const surface = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(() => ({
    field: { value: makeNoise() },
    centers: { value: islandCenters.map(({ x, z }) => new Vector2(x, z)) },
    time: { value: 0 }, chart: { value: 0 }, launch: { value: new Vector2() },
  }), []);
  useEffect(() => () => uniforms.field.value.dispose(), [uniforms]);
  useFrame(({ camera, clock }) => {
    sky.current?.position.copy(camera.position);
    if (!surface.current) return;
    const shader = surface.current.uniforms;
    shader.time.value = reducedMotion ? 0 : clock.elapsedTime;
    shader.chart.value = MathUtils.smoothstep(camera.position.y, 8, 75);
    const boat = boatRef.current;
    if (boat) shader.launch.value.set(boat.position.x, boat.position.z);
  });
  return <>
    <mesh ref={sky} renderOrder={-2}>
      <sphereGeometry args={[700, 32, 16]} />
      <shaderMaterial uniforms={uniforms} vertexShader={worldVertex} fragmentShader={skyFragment} side={BackSide} depthWrite={false} />
    </mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.35, 0]} renderOrder={-1}>
      <planeGeometry args={[1400, 1400]} />
      <shaderMaterial ref={surface} uniforms={uniforms} vertexShader={worldVertex} fragmentShader={seaFragment} />
    </mesh>
  </>;
}

// Batch the beach, understory, and palm crowns into a single indexed mesh per island.
function growIsland(seed: number) {
  const random = randomSequence(seed * 127);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  function vertex(x: number, y: number, z: number, color: Color) {
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
    return positions.length / 3 - 1;
  }
  function join(a: number, b: number, c: number, d: number) {
    indices.push(a, b, c, c, b, d);
  }
  const tau = Math.PI * 2;
  const radius = (a: number) => 7.42 + .47 * Math.sin(3*a+seed) + .36 * Math.cos(5*a-seed) + .13 * Math.sin(11*a);
  const height = (r: number, a: number) => 1.64 - 2 * Math.pow(r, 2.35) + .12 * Math.sin(4*a+seed)*r;
  const sand = new Color(0xffe2a7);
  const grass = new Color(0x577a39);
  for (let row = 0; row <= 26; row++) {
    const r = row / 24;
    for (let i = 0; i <= 96; i++) {
      const a = i * tau / 96;
      const distance = r * radius(a);
      const beach = MathUtils.smoothstep(r+.03*Math.cos(6*a), .64, .76);
      const color = grass.clone().lerp(sand, beach).multiplyScalar((.92 + random()*.12)*(r>.95 ? .74 : 1));
      const v = vertex(distance*Math.cos(a), height(r,a), distance*Math.sin(a), color);
      if (row && i) join(v-98, v-97, v-1, v);
    }
  }

  // Vary leaf size, tilt and hue by plant. Shaded bases give the canopy depth.
  function leafFan(x: number, y: number, z: number, scale: number, palm: boolean) {
    const hue = .208 + random()*.14;
    const count = palm ? 14 : 19;
    const steps = palm ? 10 : 3;
    for (let i = 0; i < count; i++) {
      const a = i*2.4 + random()*.46;
      const reach = scale * (.48 + .52*random());
      const lift = scale * (.32 + random()*.9);
      const fall = scale * (palm ? 1.07 : .53);
      const color = new Color().setHSL(hue+random()*.035, .48+random()*.29, .21+random()*.19);
      const cos = Math.cos(a), sin = Math.sin(a);
      for (let j = 0; j <= steps; j++) {
        const t = j / steps;
        const width = scale * (palm ? .158 : .25) * Math.sin(Math.PI*t)**.67 * (j%2 ? .81 : 1);
        for (let k = -1; k <= 1; k++) {
          const d = reach*t + Math.abs(k)*width*.35;
          const v = vertex(x+cos*d-sin*width*k, y+lift*t-fall*t*t-Math.abs(k)*width*.49,
            z+sin*d+cos*width*k, color.clone().multiplyScalar((.48+.85*t)*(k===0 ? 1.16 : .84)));
          if (j && k > -1) join(v-4, v-3, v-1, v);
        }
      }
    }
  }
  for (let i = 0; i < 84; i++) {
    const a = i*2.4;
    const r = .39 + random()*.36;
    const x = Math.cos(a)*radius(a)*r, z = Math.sin(a)*radius(a)*r;
    const y = height(r,a)-.1;
    if (i >= 12) {
      leafFan(x,y,z,(.77-r)*2.6+.65+random()*.68,false);
      continue;
    }
    const h = 1.35 + random()*2.12;
    const lean = random()*.95;
    for (let j = 0; j <= 8; j++) {
      const t = j/8;
      const thickness = .15-.085*t;
      for (let k = 0; k <= 7; k++) {
        const angle = k*tau/7;
        const v = vertex(x+Math.cos(a)*lean*t*t+Math.cos(angle)*thickness,y+t*h,
          z+Math.sin(a)*lean*t*t+Math.sin(angle)*thickness,new Color(j%2 ? 0x97623e : 0x76513a));
        if (j && k) join(v-9,v-8,v-1,v);
      }
    }
    leafFan(x+Math.cos(a)*lean,y+h,z+Math.sin(a)*lean,1.44+random()*.88,true);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function Column({ x, z, height = 3.4 }: { x: number; z: number; height?: number }) {
  return <group position={[x, 1.63, z]}>
    <mesh castShadow position={[0, height / 2, 0]}>
      <cylinderGeometry args={[0.32, 0.42, height, 8]} />
      <meshStandardMaterial color="#e5d8b6" roughness={0.96} />
    </mesh>
    <mesh castShadow position={[0, height, 0]}>
      <boxGeometry args={[0.95, 0.28, 0.95]} />
      <meshStandardMaterial color="#eee0bd" roughness={0.96} />
    </mesh>
  </group>;
}

function Landmark({ id }: { id: string }) {
  switch (id) {
    case 'exacttarget':
      return <group>
        <mesh castShadow position={[0, 3.36, 0]}>
          <cylinderGeometry args={[.79, 1.18, 4.42, 36]} />
          <meshStandardMaterial color={0xfff7df} />
        </mesh>
        <mesh position={[0, 4.72, 0]}>
          <cylinderGeometry args={[.85, .912, .7, 36]} />
          <meshStandardMaterial color={0xe44829} />
        </mesh>
        {[5.56, 6.46].map(y => <mesh key={y} position={[0,y,0]}>
          <cylinderGeometry args={[1.04, 1.03, .13, 36]} />
          <meshStandardMaterial color={0x1b3742} />
        </mesh>)}
        <mesh position={[0, 6, 0]}>
          <cylinderGeometry args={[.59, .59, .83, 24]} />
          <meshBasicMaterial color={0xffdd7c} />
        </mesh>
        {Array.from({ length: 8 }, (_,i) => <mesh key={i}
          position={[.62*Math.cos(i*Math.PI/4),6,.62*Math.sin(i*Math.PI/4)]}>
          <cylinderGeometry args={[.05,.05,.88,8]} />
          <meshStandardMaterial color={0x1b3742} />
        </mesh>)}
        <mesh position={[0, 6.86, 0]}>
          <coneGeometry args={[1.04, .71, 24]} />
          <meshStandardMaterial color={0xcc321c} />
        </mesh>
      </group>;
    case 'xhatch':
      return <group>
        <mesh castShadow position={[0, 2.35, 0]}>
          <boxGeometry args={[4.9, 1.4, 3.9]} />
          <meshStandardMaterial color="#c5966d" roughness={1} />
        </mesh>
        <mesh castShadow position={[0, 3.3, 0]} rotation={[0, 0, Math.PI / 8]}>
          <boxGeometry args={[3.25, 0.3, 4.45]} />
          <meshStandardMaterial color="#754e3d" roughness={1} />
        </mesh>
        <mesh castShadow position={[0, 3.3, 0]} rotation={[0, 0, -Math.PI / 8]}>
          <boxGeometry args={[3.25, 0.3, 4.45]} />
          <meshStandardMaterial color="#94654a" roughness={1} />
        </mesh>
        <mesh position={[0, 2.5, 2.04]}>
          <boxGeometry args={[1.4, 1.1, 0.08]} />
          <meshStandardMaterial color="#345c60" roughness={0.85} />
        </mesh>
        <Column x={-3.2} z={-2.9} height={2.6} />
      </group>;
    case 'black-pixel':
      return <group>
        <mesh castShadow position={[0, 4.2, 0]}>
          <boxGeometry args={[3.25, 5.1, 3.25]} />
          <meshStandardMaterial color="#262d30" roughness={0.86} />
        </mesh>
        <mesh castShadow position={[-1.85, 3.1, 1.05]}>
          <boxGeometry args={[1.15, 1.15, 1.15]} />
          <meshStandardMaterial color="#485258" roughness={0.88} />
        </mesh>
        <mesh castShadow position={[2.1, 4.2, -0.9]}>
          <boxGeometry args={[1.35, 1.35, 1.35]} />
          <meshStandardMaterial color="#3a444a" roughness={0.88} />
        </mesh>
        <mesh castShadow position={[0.9, 7.2, -0.45]}>
          <boxGeometry args={[0.92, 0.92, 0.92]} />
          <meshStandardMaterial color="#5a6a6c" roughness={0.88} />
        </mesh>
        <Column x={-3.3} z={-2.2} height={2.3} />
      </group>;
    case 'one-medical':
      return <group>
        <mesh castShadow position={[0, 2.95, 0]}>
          <boxGeometry args={[5.5, 2.7, 3.8]} />
          <meshStandardMaterial color="#e8e8da" roughness={0.92} />
        </mesh>
        <mesh castShadow position={[0, 4.42, 0]}>
          <boxGeometry args={[5.9, 0.3, 4.15]} />
          <meshStandardMaterial color="#5f9994" roughness={0.92} />
        </mesh>
        <mesh position={[0, 3.25, 1.93]}>
          <boxGeometry args={[0.42, 1.5, 0.08]} />
          <meshStandardMaterial color="#3f8b87" roughness={0.8} />
        </mesh>
        <mesh position={[0, 3.25, 1.99]}>
          <boxGeometry args={[1.5, 0.42, 0.08]} />
          <meshStandardMaterial color="#3f8b87" roughness={0.8} />
        </mesh>
        <mesh position={[0, 4.62, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.76, 0.94, 24]} />
          <meshBasicMaterial color="#d7f1dc" side={DoubleSide} />
        </mesh>
      </group>;
    case 'webflow':
      return <group>
        <mesh castShadow position={[0, 2.05, 0]}>
          <cylinderGeometry args={[2.9, 3.2, 0.85, 8]} />
          <meshStandardMaterial color="#c2d0b1" roughness={0.92} />
        </mesh>
        <mesh castShadow position={[-1.1, 5.2, 0]} rotation={[0, 0, -0.13]}>
          <coneGeometry args={[1.4, 6.8, 3]} />
          <meshStandardMaterial color="#2f6490" roughness={0.67} />
        </mesh>
        <mesh castShadow position={[1.6, 4.35, 0.35]} rotation={[0, 0, 0.17]}>
          <coneGeometry args={[1.2, 5.1, 3]} />
          <meshStandardMaterial color="#6a9fba" roughness={0.67} />
        </mesh>
        <mesh castShadow position={[0.3, 3.4, 1.9]}>
          <boxGeometry args={[2.8, 0.35, 1.1]} />
          <meshStandardMaterial color="#e2e6d0" roughness={0.9} />
        </mesh>
      </group>;
    case 'replit':
      return <group>
        <mesh castShadow position={[-1.25, 2.55, 0]}>
          <boxGeometry args={[2.4, 1.9, 2.4]} />
          <meshStandardMaterial color="#d57748" roughness={0.84} />
        </mesh>
        <mesh castShadow position={[1.3, 3.65, 0]}>
          <boxGeometry args={[2.4, 2.4, 2.4]} />
          <meshStandardMaterial color="#e69457" roughness={0.84} />
        </mesh>
        <mesh castShadow position={[-0.35, 5.55, 0]}>
          <boxGeometry args={[2.1, 1.65, 2.1]} />
          <meshStandardMaterial color="#c96342" roughness={0.84} />
        </mesh>
        <mesh castShadow position={[-2.95, 2.15, -2.8]}>
          <dodecahedronGeometry args={[1.08, 0]} />
          <meshStandardMaterial color="#9a6954" roughness={1} />
        </mesh>
      </group>;
    case 'atlassian':
      return <group>
        <mesh castShadow position={[-1.5, 4.7, 0]} rotation={[0, 0, -0.12]}>
          <coneGeometry args={[1.5, 6.2, 3]} />
          <meshStandardMaterial color="#376b92" roughness={0.78} />
        </mesh>
        <mesh castShadow position={[1.5, 5.1, 0]} rotation={[0, 0, 0.12]}>
          <coneGeometry args={[1.45, 6.9, 3]} />
          <meshStandardMaterial color="#6aa2ba" roughness={0.78} />
        </mesh>
        <mesh castShadow position={[0, 3.1, 0.45]}>
          <boxGeometry args={[4.1, 0.42, 1.6]} />
          <meshStandardMaterial color="#d8e1cf" roughness={0.9} />
        </mesh>
        <mesh position={[0, 5.2, 1.0]}>
          <sphereGeometry args={[0.5, 10, 8]} />
          <meshStandardMaterial color="#d8e1d6" roughness={0.62} />
        </mesh>
        <Column x={-3.5} z={-2.6} height={2.5} />
      </group>;
    default:
      return null;
  }
}

function Island({ id, active, onSelect }: { id: string; active: boolean; onSelect: (id: string) => void }) {
  const { gl } = useThree();
  const position = ISLAND_POSITIONS[id];
  const terrain = useMemo(() => growIsland(ISLAND_ORDER.findIndex(key => key === id)+1), [id]);
  return <group
    position={[position.x, 0, position.z]}
    onClick={(event) => { event.stopPropagation(); onSelect(id); }}
    onPointerOver={(event) => { event.stopPropagation(); gl.domElement.style.cursor = 'pointer'; }}
    onPointerOut={() => { gl.domElement.style.cursor = ''; }}
  >
    {active && <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.30,0]}>
      <ringGeometry args={[8.9,9,112]} />
      <meshBasicMaterial color={0xffefad} transparent opacity={.56} depthWrite={false} />
    </mesh>}
    <mesh geometry={terrain} receiveShadow castShadow>
      <meshLambertMaterial vertexColors side={DoubleSide} />
    </mesh>
    <Landmark id={id} />
  </group>;
}

function buildLaunch() {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  // Sweep a flared cross-section from the transom to the raised stem.
  const section = [
    [0,-.71,0x152f3c], [.66,-.56,0x1d4958], [.89,-.17,0x137085],
    [.93,-.08,0xe58444], [.99,.21,0xffecd3], [1,.29,0x864126],
    [.90,.29,0xe9a55a], [.88,.17,0x6c3723], [.77,-.08,0x633b28],
    ...Array.from({ length: 17 }, (_,i) => [(.77-i*.045),-.06,i%2 ? 0xd09158 : 0xad643b]),
    [0,-.06,0xaa6136],
  ];
  for (const side of [-1,1]) {
    for (let j=0; j<=36; j++) {
      const t = j/36;
      const width = .82+.66*t-1.48*t**3;
      section.forEach(([x,y,paint],i) => {
        const v = positions.length/3;
        positions.push(x*side*width, y+.29*t**5, 1.95-4.68*t);
        const color = new Color(paint);
        colors.push(color.r,color.g,color.b);
        if (j && i) indices.push(v-1-section.length,v-1,v-section.length,v-section.length,v-1,v);
      });
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function Boat({ boatRef }: { boatRef: RefObject<Group | null> }) {
  const hull = useMemo(buildLaunch, []);
  return <group ref={boatRef}>
    <mesh geometry={hull}>
      <meshStandardMaterial vertexColors side={DoubleSide} roughness={.54} />
    </mesh>
    <mesh position={[0,-.12,1.94]}>
      <boxGeometry args={[1.54,.76,.08]} />
      <meshStandardMaterial color={0x754831} />
    </mesh>
    {[-1.26,.66].map(z => <mesh key={z} position={[0,.18,z]}>
      <boxGeometry args={[z>0 ? 1.7 : 1.45,.09,.39]} />
      <meshStandardMaterial color={0xd18d51} />
    </mesh>)}
    {Array.from({length: 4},(_,i) => <mesh key={i} rotation={[-Math.PI/2,0,0]} position={[.14,.262+i*.056,-1.26]}>
      <torusGeometry args={[.164+i*.009,.032,6,28]} />
      <meshStandardMaterial color={0xeac890} />
    </mesh>)}
    <group position={[.37,.2,.64]}>
      <mesh position={[0,.32,0]} scale={[.33,.43,.245]}>
        <sphereGeometry args={[1,20,14]} />
        <meshStandardMaterial color={0x1a4864} />
      </mesh>
      <mesh position={[0,.73,0]} scale={[.196,.228,.202]}>
        <sphereGeometry args={[1,18,14]} />
        <meshStandardMaterial color={0x623625} />
      </mesh>
      <mesh position={[0,.89,0]}>
        <cylinderGeometry args={[.364,.39,.04,36]} />
        <meshStandardMaterial color={0xf9cf83} />
      </mesh>
      <mesh position={[0,.965,0]}>
        <cylinderGeometry args={[.174,.214,.168,28]} />
        <meshStandardMaterial color={0xf5bd6b} />
      </mesh>
      <mesh position={[0,.937,0]}>
        <cylinderGeometry args={[.207,.218,.048,28]} />
        <meshStandardMaterial color={0xa43824} />
      </mesh>
    </group>
  </group>;
}

function BoatController({ boatRef, reducedMotion, destinationId, viewMode, controls, onArrive, onManual, onPosition }: Omit<Props, 'activeId' | 'onSelect'> & { boatRef: RefObject<Group | null>; reducedMotion: boolean }) {
  const { camera, gl, size } = useThree();
  const position = useRef<Point>({ ...START });
  const heading = useRef(START_HEADING);
  const route = useRef<Point[]>([]);
  const arrivedDestination = useRef<string | null>(null);
  const manualOverride = useRef<string | null>(null);
  const insideIslands = useRef(new Set<string>());
  const keyState = useRef<DirectionControls>({ forward: false, backward: false, left: false, right: false });
  const lookTarget = useRef(new Vector3(-66, 1.3, 11));
  const cameraTarget = useMemo(() => new Vector3(), []);
  const cameraLook = useMemo(() => new Vector3(), []);
  const cameraInitialized = useRef(false);
  const lastPositionReport = useRef(-1);

  useEffect(() => {
    arrivedDestination.current = null;
    manualOverride.current = null;
    route.current = destinationId ? planWaterRoute(position.current, destinationId) : [];
  }, [destinationId]);

  useEffect(() => {
    const canvas = gl.domElement;
    const stage = canvas.closest('.co-world') ?? canvas;
    const keyMap: Record<string, keyof DirectionControls> = {
      w: 'forward', ArrowUp: 'forward', s: 'backward', ArrowDown: 'backward',
      a: 'left', ArrowLeft: 'left', d: 'right', ArrowRight: 'right',
    };
    const isFocused = () => document.activeElement === stage || stage.contains(document.activeElement);
    const onDown = (event: KeyboardEvent) => {
      const direction = keyMap[event.key.length === 1 ? event.key.toLowerCase() : event.key];
      if (!direction || !isFocused()) return;
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      keyState.current[direction] = true;
    };
    const onUp = (event: KeyboardEvent) => {
      const direction = keyMap[event.key.length === 1 ? event.key.toLowerCase() : event.key];
      if (direction) keyState.current[direction] = false;
    };
    const clearKeys = () => { keyState.current = { forward: false, backward: false, left: false, right: false }; };
    const focusCanvas = () => canvas.focus({ preventScroll: true });
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', 'Sail the career archipelago. Use W A S D or arrow keys to steer, or choose an island from the chart.');
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', focusCanvas);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', clearKeys);
    return () => {
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', focusCanvas);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', clearKeys);
    };
  }, [gl]);

  useFrame((state, frameDelta) => {
    const delta = Math.min(frameDelta, 0.05);
    const current = position.current;
    const pressed = {
      forward: controls.forward || keyState.current.forward,
      backward: controls.backward || keyState.current.backward,
      left: controls.left || keyState.current.left,
      right: controls.right || keyState.current.right,
    };
    const manual = Object.values(pressed).some(Boolean);
    if (manual && destinationId && manualOverride.current !== destinationId) {
      manualOverride.current = destinationId;
      route.current = [];
      onManual?.();
    }

    const destination = destinationId ? ISLAND_POSITIONS[destinationId] : null;
    const autoSailing = destination && arrivedDestination.current !== destinationId && manualOverride.current !== destinationId && !manual;
    let speed = 0;
    if (autoSailing && reducedMotion) {
      const angle = Math.atan2(current.z - destination.z, current.x - destination.x);
      current.x = destination.x + Math.cos(angle) * DOCK_RADIUS;
      current.z = destination.z + Math.sin(angle) * DOCK_RADIUS;
    } else if (autoSailing) {
      const target = route.current[0] ?? destination;
      const dx = target.x - current.x;
      const dz = target.z - current.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 1.7 && route.current.length > 1) route.current.shift();
      const desired = Math.atan2(dx, -dz);
      const difference = Math.atan2(Math.sin(desired - heading.current), Math.cos(desired - heading.current));
      heading.current += MathUtils.clamp(difference, -2.25 * delta, 2.25 * delta);
      speed = Math.abs(difference) > 0.9 ? 1.2 : 11.5 * Math.max(0.35, 1 - Math.abs(difference) / 1.8);
      speed = Math.min(speed, Math.max(0, distance - (route.current.length > 1 ? 0 : 0.15)) / Math.max(delta, 0.001));
    } else if (manual) {
      const turn = Number(pressed.right) - Number(pressed.left);
      const throttle = Number(pressed.forward) - Number(pressed.backward);
      speed = throttle * 10.5 || (turn ? 6.4 : 0);
      heading.current += turn * Math.sign(speed) * 1.48 * delta;
    }

    if (speed !== 0) {
      current.x = MathUtils.clamp(current.x + Math.sin(heading.current) * speed * delta, -WORLD_BOUNDS.x, WORLD_BOUNDS.x);
      current.z = MathUtils.clamp(current.z - Math.cos(heading.current) * speed * delta, -WORLD_BOUNDS.z, WORLD_BOUNDS.z);
      for (const center of islandCenters) {
        const dx = current.x - center.x;
        const dz = current.z - center.z;
        const distance = Math.hypot(dx, dz);
        if (distance < OBSTACLE_RADIUS) {
          const scale = OBSTACLE_RADIUS / Math.max(distance, 0.001);
          current.x = center.x + dx * scale;
          current.z = center.z + dz * scale;
        }
      }
    }

    for (const id of ISLAND_ORDER) {
      const center = ISLAND_POSITIONS[id];
      const distance = Math.hypot(current.x - center.x, current.z - center.z);
      const arrivedForDestination = id === destinationId && arrivedDestination.current !== id && distance <= ARRIVAL_RADIUS;
      if (arrivedForDestination) arrivedDestination.current = id;
      if (distance <= ARRIVAL_RADIUS && (!insideIslands.current.has(id) || arrivedForDestination)) {
        insideIslands.current.add(id);
        onArrive(id);
      } else if (distance > ARRIVAL_RADIUS + 2) {
        insideIslands.current.delete(id);
      }
    }

    if (boatRef.current) {
      boatRef.current.position.set(current.x, reducedMotion ? 0.15 : 0.15 + Math.sin(state.clock.elapsedTime * 2.1) * 0.028, current.z);
      boatRef.current.rotation.set(reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 1.3) * 0.012, -heading.current, reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 1.8) * 0.025);
    }

    const aspect = size.width / Math.max(size.height, 1);
    const portrait = aspect < 0.82;
    const mapDistance = Math.max(122, 83 / (Math.tan(MathUtils.degToRad(24)) * Math.max(aspect, 0.35)));
    if (camera instanceof PerspectiveCamera) {
      const desiredFov = viewMode === 'map' || reducedMotion ? 48 : portrait ? 64 : 52;
      const nextFov = reducedMotion ? desiredFov : MathUtils.lerp(camera.fov, desiredFov, 1 - Math.exp(-5 * delta));
      if (Math.abs(camera.fov - nextFov) > 0.01) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
    }
    if (viewMode === 'map' || reducedMotion) {
      cameraTarget.set(0, mapDistance * 0.88, mapDistance * 0.47);
      cameraLook.set(0, 0, 0);
    } else {
      const behind = portrait ? 6.4 : 5.4;
      cameraTarget.set(
        current.x - Math.sin(heading.current) * behind,
        portrait ? 2.8 : 3.05,
        current.z + Math.cos(heading.current) * behind,
      );
      cameraLook.set(
        current.x + Math.sin(heading.current) * (portrait ? 3 : 6),
        portrait ? 1.52 : 2.06,
        current.z - Math.cos(heading.current) * (portrait ? 3 : 6),
      );
    }
    const cameraBlend = reducedMotion ? 1 : 1 - Math.exp(-7 * delta);
    if (!cameraInitialized.current) {
      camera.position.copy(cameraTarget);
      lookTarget.current.copy(cameraLook);
      cameraInitialized.current = true;
    } else {
      camera.position.lerp(cameraTarget, cameraBlend);
      lookTarget.current.lerp(cameraLook, cameraBlend);
    }
    camera.lookAt(lookTarget.current);

    if (onPosition && state.clock.elapsedTime - lastPositionReport.current > 0.1) {
      lastPositionReport.current = state.clock.elapsedTime;
      onPosition(current.x, current.z);
    }
  });
  return null;
}

function World(props: Props) {
  const boatRef = useRef<Group>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const chart = props.viewMode === 'map' || reducedMotion;
  return <>
    <fog attach="fog" args={[0xb8e2ed, chart ? 650 : 22, chart ? 800 : 104]} />
    <hemisphereLight args={[0xe0f3ff, 0x98bda8, 1.84]} />
    <directionalLight
      castShadow
      position={[-46, 74, -24]}
      intensity={2.48}
      color="#fff0d0"
      shadow-autoUpdate={false}
      shadow-needsUpdate={true}
      shadow-mapSize={[1024, 1024]}
      shadow-camera-left={-90}
      shadow-camera-right={90}
      shadow-camera-top={55}
      shadow-camera-bottom={-55}
      shadow-bias={-0.00016}
      shadow-normalBias={0.06}
    />
    <Sea boatRef={boatRef} reducedMotion={reducedMotion} />
    {chart && routeMarks.map((mark, index) => <mesh key={index} rotation={[-Math.PI/2,0,0]} position={[mark.x,-.27,mark.z]}>
      <circleGeometry args={[.24,8]} />
      <meshBasicMaterial color={0xfff7db} />
    </mesh>)}
    {ISLAND_ORDER.map((id) => <Island key={id} id={id} active={chart && (id === props.activeId || id === props.destinationId)} onSelect={props.onSelect} />)}
    <Boat boatRef={boatRef} />
    <BoatController reducedMotion={reducedMotion} boatRef={boatRef} {...props} />
  </>;
}

export default function CareerArchipelagoScene(props: Props) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(true);
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    let onscreen = true;
    const update = () => setActive(onscreen && document.visibilityState === 'visible');
    const observer = new IntersectionObserver(([entry]) => { onscreen = entry.isIntersecting; update(); }, { threshold: 0.01 });
    observer.observe(wrapper);
    document.addEventListener('visibilitychange', update);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', update); };
  }, []);
  return <div ref={wrapperRef} className="co-world__scene">
    <Canvas
      shadows
      flat
      frameloop={active ? 'always' : 'never'}
      dpr={[1, 1.5]}
      camera={{ position: [-96, 10, 13], fov: 48, near: 0.1, far: 800 }}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
    >
      <World {...props} />
    </Canvas>
  </div>;
}
