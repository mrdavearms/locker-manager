/** The smallest side of anything people have to grab or click (WCAG 2.2, 2.5.8). */
export const MIN_TARGET_PX = 24
/** A thin line is drawn at least this tall, so it can be seen. */
const MIN_DRAWN_PX = 4

export interface GrabBox {
  drawnWidth: number
  drawnHeight: number
  left: number
  top: number
  width: number
  height: number
  /** The grab area is larger than the part itself, so it sits above its neighbours. */
  thin: boolean
}

/**
 * Where one part of a label is drawn in the layout designer, and the area that grabs it.
 * A thin part, such as a line, is drawn at its own size in the middle of a larger area.
 */
export function grabBox(
  e: { x: number; y: number; w: number; h: number },
  pxPerMm: number
): GrabBox {
  const drawnWidth = e.w * pxPerMm
  const drawnHeight = Math.max(MIN_DRAWN_PX, e.h * pxPerMm)
  const width = Math.max(MIN_TARGET_PX, drawnWidth)
  const height = Math.max(MIN_TARGET_PX, drawnHeight)
  return {
    drawnWidth,
    drawnHeight,
    width,
    height,
    left: e.x * pxPerMm - (width - drawnWidth) / 2,
    top: e.y * pxPerMm - (height - drawnHeight) / 2,
    thin: width > drawnWidth || height > drawnHeight
  }
}
