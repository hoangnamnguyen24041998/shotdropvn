/**
 * Formatting helpers for Pro custom session auto-end schedules.
 */

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function isSameLocalDate(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatAutoEndDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Thủ công';
  const target = new Date(iso);
  if (!Number.isFinite(target.getTime())) return 'Thủ công';

  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);

  const timeStr = `${pad2(target.getHours())}:${pad2(target.getMinutes())}`;
  if (isSameLocalDate(target, now)) {
    return `${timeStr} hôm nay`;
  }
  if (isSameLocalDate(target, tomorrow)) {
    return `${timeStr} ngày mai`;
  }
  return `${timeStr} • ${pad2(target.getDate())}/${pad2(target.getMonth() + 1)}`;
}

export function formatAutoEndRemaining(
  iso: string | null | undefined,
  nowMs = Date.now()
): string | null {
  if (!iso) return null;
  const endMs = new Date(iso).getTime();
  if (!Number.isFinite(endMs)) return null;

  const diffMs = endMs - nowMs;
  if (diffMs <= 0) return 'đang kết thúc...';

  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes < 60) {
    return `còn ${totalMinutes}p`;
  }
  const totalHours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;
  if (totalHours < 24) {
    return remMinutes > 0
      ? `còn ${totalHours}g ${remMinutes}p`
      : `còn ${totalHours} giờ`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `còn ${days} ngày ${remHours}g` : `còn ${days} ngày`;
}
