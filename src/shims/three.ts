/**
 * Client bundler entry for `three`. Replaces deprecated {@link THREE.Clock} with {@link TimerClock}.
 * @react-three/fiber still constructs `new THREE.Clock()` internally (three r183+ warns).
 */
export * from 'three-core';
export { TimerClock as Clock } from '../utils/timerClock';