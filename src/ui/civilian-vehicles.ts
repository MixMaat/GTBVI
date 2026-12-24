export const civilianVehicles = {
  civilianSportcar: { width: 174, top: 295, ground: 775, rearX: 308, frontX: 1203, axleY: 634, wheelCanvas: 296, radius: 139.5 },
  civilianConvertible: { width: 208, top: 324, ground: 797, rearX: 317, frontX: 1249, axleY: 672, wheelCanvas: 296, radius: 125 },
  civilianSedan: { width: 184, top: 292, ground: 804, rearX: 335, frontX: 1246, axleY: 676, wheelCanvas: 296, radius: 128 },
  civilianSuv: { width: 190, top: 227, ground: 846, rearX: 338, frontX: 1234, axleY: 703, wheelCanvas: 302, radius: 143 },
  civilianTaxi: { width: 195, top: 251, ground: 793, rearX: 359, frontX: 1211, axleY: 672, wheelCanvas: 296, radius: 121 },
  civilianMusclecar: { width: 192, top: 311, ground: 787, rearX: 350, frontX: 1232, axleY: 654, wheelCanvas: 296, radius: 133 },
} as const;
export type CivilianId = keyof typeof civilianVehicles;
export const civilianIds = Object.keys(civilianVehicles) as CivilianId[];
export function isCivilian(id: string): id is CivilianId { return Object.prototype.hasOwnProperty.call(civilianVehicles, id); }
