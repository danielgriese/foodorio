/** The swipe rule of the Quick picks deck, apart from the card that moves. */

export type SwipeDirection = "left" | "right";

/** Release past this distance (px) answers the card: about 30% of a 390px phone's card. */
export const SWIPE_DISTANCE = 110;
/** A flick faster than this (px/s) answers too, once it moved `FLICK_MIN_DISTANCE`. */
export const SWIPE_VELOCITY = 600;
export const FLICK_MIN_DISTANCE = 30;

/** The direction a released drag answers, or null to spring the card back. */
export function releaseDirection(offsetX: number, velocityX: number): SwipeDirection | null {
  const direction: SwipeDirection = offsetX > 0 ? "right" : "left";

  if (Math.abs(offsetX) >= SWIPE_DISTANCE) return direction;

  const flick =
    Math.abs(velocityX) >= SWIPE_VELOCITY &&
    Math.abs(offsetX) >= FLICK_MIN_DISTANCE &&
    Math.sign(velocityX) === Math.sign(offsetX);

  return flick ? direction : null;
}
