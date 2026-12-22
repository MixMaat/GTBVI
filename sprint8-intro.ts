import { sprintOpponent } from '../games/sprint8/rivals';

// Seven distinct rivals; Dante returns for the final round. The eight slots
// fit inside the first 140 seconds, before the existing ten-second preparation.
export function warmIntro(elapsed: number, width: number, playerX: number) {
  if (!Number.isFinite(elapsed) || elapsed < 4 || elapsed >= 140) return undefined;
  const round = Math.floor((elapsed - 4) / 17) + 1;
  const t = (elapsed - 4) % 17;
  const target = playerX + width * 0.13;
  const ease = (p: number) => p * p * (3 - 2 * p);
  const x = t < 4 ? width + 160 + (target - width - 160) * ease(t / 4)
    : t < 13 ? target : target + (-160 - target) * ease((t - 13) / 4);
  return { round, id: sprintOpponent(round), x };
}

export function rivalDepth(round: number) {
  const lane = (Math.max(1, round) - 1) % 3;
  return { offset: [-0.12, -0.07, -0.17][lane]!, scale: [0.94, 0.98, 0.90][lane]! };
}
