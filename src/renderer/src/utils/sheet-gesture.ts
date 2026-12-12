/**
 * 判断全屏播放页下拉手势是否应触发收起。
 * 满足足够下拉距离或快速轻滑速度任一条件即收起。
 */
export function shouldDismissSheet(
  deltaY: number,
  velocityPxPerMs: number,
  viewportHeight: number
): boolean {
  if (!Number.isFinite(deltaY) || deltaY <= 0) return false
  const safeHeight = Math.max(320, Number.isFinite(viewportHeight) ? viewportHeight : 800)
  const distanceThreshold = Math.min(120, Math.max(72, safeHeight * 0.16))
  if (deltaY >= distanceThreshold) return true
  if (deltaY >= 36 && Number.isFinite(velocityPxPerMs) && velocityPxPerMs >= 0.45) {
    return true
  }
  return false
}
