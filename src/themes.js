export const LEVEL_THEMES = [
  {
    name: 'Gray',
    stoneBase: '#4f4a46',
    bricks: ['#645e59', '#5a5450', '#58524d', '#6b645e', '#56504b'],
    brickHighlight: '#7c746c',
    brickShadow: '#38332f',
    ceilingTop: '#0f0d12',
    ceilingBottom: '#1e1a20',
    floorTop: '#1e1916',
    floorBottom: '#362e29',
  },
  {
    name: 'Tan',
    stoneBase: '#6b563c',
    bricks: ['#8a704e', '#7c6445', '#765e40', '#947855', '#70593d'],
    brickHighlight: '#ab8d67',
    brickShadow: '#4a3a26',
    ceilingTop: '#17110b',
    ceilingBottom: '#291f15',
    floorTop: '#261d14',
    floorBottom: '#473626',
  },
  {
    name: 'Red',
    stoneBase: '#5e2e2b',
    bricks: ['#7d3d38', '#703531', '#69302c', '#87433e', '#622b28'],
    brickHighlight: '#a15650',
    brickShadow: '#3d1b19',
    ceilingTop: '#160b0c',
    ceilingBottom: '#291315',
    floorTop: '#241212',
    floorBottom: '#422220',
  },
  {
    name: 'Blue',
    stoneBase: '#334659',
    bricks: ['#455e75', '#3c5369', '#384e63', '#4d6780', '#34485c'],
    brickHighlight: '#64819c',
    brickShadow: '#1f2c38',
    ceilingTop: '#0a1017',
    ceilingBottom: '#14202e',
    floorTop: '#121b26',
    floorBottom: '#233447',
  },
  {
    name: 'Gold',
    stoneBase: '#6e5825',
    bricks: ['#967833', '#856a2c', '#7d6328', '#a38239', '#755c24'],
    brickHighlight: '#bfa04e',
    brickShadow: '#473814',
    ceilingTop: '#171208',
    ceilingBottom: '#2b2210',
    floorTop: '#261f0e',
    floorBottom: '#473a1b',
  },
];

/**
 * Returns the 0..4 theme index for a 1-based level number.
 */
export function getLevelThemeIndex(levelNumber = 1) {
  const lvl = Math.max(1, Math.floor(Number(levelNumber) || 1));
  return (lvl - 1) % LEVEL_THEMES.length;
}

/**
 * Returns the wall/ceiling/floor palette for the given 1-based level number.
 */
export function getLevelTheme(levelNumber = 1) {
  return LEVEL_THEMES[getLevelThemeIndex(levelNumber)];
}

