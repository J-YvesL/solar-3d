// Degrees: conversion factors and normalisation.

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;

/** Normalize degrees to [0, 360). Works correctly for negative inputs. */
export function mod360(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/** Normalise an angle to −180..180 degrees. */
export function normalize180(deg: number): number {
  const m = mod360(deg);
  return m > 180 ? m - 360 : m;
}
