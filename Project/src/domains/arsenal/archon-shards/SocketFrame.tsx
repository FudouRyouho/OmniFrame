/** El marco hexagonal de un shard: el borde, una barra por lado y un rayo por vértice. */
const CENTER = { x: 118, y: 107 };
const ANGLES = [0, 60, 120, 180, 240, 300];

type Point = [x: number, y: number];

const pointAt = (radius: number, angle: number): Point => {
  const radians = (angle * Math.PI) / 180;
  return [CENTER.x + radius * Math.cos(radians), CENTER.y + radius * Math.sin(radians)];
};
const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const text = (point: Point) => point.map((n) => n.toFixed(1)).join(",");

const HEXAGON = ANGLES.map((angle) => text(pointAt(117, angle))).join(" ");
const BARS = ANGLES.map((angle) => {
  const [outerA, outerB, innerB, innerA] = [pointAt(106, angle), pointAt(106, angle + 60), pointAt(92, angle + 60), pointAt(92, angle)];
  // Cada barra queda corta de las esquinas.
  const corners = [between(outerA, outerB, 0.13), between(outerA, outerB, 0.87), between(innerA, innerB, 0.87), between(innerA, innerB, 0.13)];
  return `M${corners.map(text).join("L")}Z`;
}).join("");
const RAYS = ANGLES.map((angle) => `M${text(pointAt(84, angle))}L${text(pointAt(148, angle))}`).join("");

const SocketFrame = () => (
  <svg viewBox="0 0 236 214" aria-hidden="true">
    <polygon points={HEXAGON} />
    <path className="bars" d={BARS} />
    <g className="rays">
      <path d={RAYS} />
      {ANGLES.map((angle) => {
        const [cx, cy] = pointAt(88, angle);
        return <circle key={angle} cx={cx} cy={cy} r="4" />;
      })}
    </g>
  </svg>
);

export default SocketFrame;
