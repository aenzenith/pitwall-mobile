// The frame the kit's scene is handed (../hud/types): the desktop's road fills it; the phone has
// no road, and its scene (../hud/bare) hands the kit none.

/** What a frame draws besides the sprites: the clock, the road's scale and lanes, and the marks the
 * road itself carries (the lane pointed at, the one looked at, a card held over its lane, the fuel's
 * dry stretch, each lane's pool of light). */
export type Frame = {
  /** Seconds the scene has run: what twinkles and pulses. */
  time: number;
  /** 0–1: the scene fading in. */
  intro: number;
  /** Now, in minutes (the road's own clock: lib/night/paint). */
  now: number;
  /** World units a minute ahead, and behind. */
  k: number;
  kp: number;
  /** The road's edges across (lib/night/layout: the lanes as they stand this frame), the lines
   * between its lanes (`edgeCount` of them) and those between a lane's sub-lanes, each with how
   * strongly it shows (`divCount` pairs). */
  road: [number, number];
  edges: Float32Array;
  edgeCount: number;
  divs: Float32Array;
  divCount: number;
  /** Where, nearer the camera than now (z), the lines between sub-lanes are gone. */
  divNear: number;
  /** The lane pointed at, and the one looked at, by their edges across (none: [1, 0]). */
  hot: [number, number];
  focus: [number, number];
  /** A card held over its lane: [its lane's edges across, 1 at the refill / 0 now, 1 while held]. */
  drop: [number, number, number, number];
  dropCol: [number, number, number];
  /** Where now's pad begins, and the refill's pad's middle (z). */
  pads: [number, number];
  /** The dry stretch before a refill: [from z, to z, 1 when there is one]. */
  dry: [number, number, number];
  /** Each lane's pool of light: rgb and strength, 8 lanes; its middle and width (`pools` of them). */
  pool: Float32Array;
  poolAt: Float32Array;
  pools: number;
};
