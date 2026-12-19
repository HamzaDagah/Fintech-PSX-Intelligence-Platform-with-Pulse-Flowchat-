export interface TreemapInputItem<T> {
  id: string;
  value: number;
  data: T;
}

export interface TreemapRect<T> {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  value: number;
  data: T;
}

/**
 * Computes a clean squarified treemap layout within [x, y, width, height].
 */
export function computeSquarifiedTreemap<T>(
  items: TreemapInputItem<T>[],
  x: number,
  y: number,
  width: number,
  height: number
): TreemapRect<T>[] {
  const valid = items
    .filter((it) => it.value > 0)
    .sort((a, b) => b.value - a.value);

  if (valid.length === 0 || width <= 0 || height <= 0) return [];

  const totalValue = valid.reduce((s, it) => s + it.value, 0);
  if (totalValue <= 0) return [];

  const totalArea = width * height;
  const scaled = valid.map((it) => ({
    ...it,
    area: (it.value / totalValue) * totalArea,
  }));

  const results: TreemapRect<T>[] = [];

  const worstAspect = (row: typeof scaled, sideLength: number): number => {
    if (row.length === 0 || sideLength <= 0) return Infinity;
    const sum = row.reduce((s, r) => s + r.area, 0);
    const maxA = Math.max(...row.map((r) => r.area));
    const minA = Math.min(...row.map((r) => r.area));
    const s2 = sideLength * sideLength;
    return Math.max((s2 * maxA) / (sum * sum), (sum * sum) / (s2 * minA));
  };

  let rx = x;
  let ry = y;
  let rw = width;
  let rh = height;
  let remaining = [...scaled];

  while (remaining.length > 0) {
    const shortSide = Math.min(rw, rh);
    const row: typeof scaled = [];
    row.push(remaining.shift()!);

    while (remaining.length > 0) {
      const candidate = remaining[0];
      const nextRow = [...row, candidate];
      if (worstAspect(nextRow, shortSide) <= worstAspect(row, shortSide)) {
        row.push(remaining.shift()!);
      } else {
        break;
      }
    }

    const rowArea = row.reduce((s, r) => s + r.area, 0);
    const horizontal = rw >= rh;

    if (horizontal) {
      const colWidth = rh > 0 ? rowArea / rh : 0;
      let curY = ry;
      for (const item of row) {
        const h = colWidth > 0 ? item.area / colWidth : 0;
        results.push({
          id: item.id,
          x: rx,
          y: curY,
          width: colWidth,
          height: h,
          value: item.value,
          data: item.data,
        });
        curY += h;
      }
      rx += colWidth;
      rw = Math.max(0, rw - colWidth);
    } else {
      const rowHeight = rw > 0 ? rowArea / rw : 0;
      let curX = rx;
      for (const item of row) {
        const w = rowHeight > 0 ? item.area / rowHeight : 0;
        results.push({
          id: item.id,
          x: curX,
          y: ry,
          width: w,
          height: rowHeight,
          value: item.value,
          data: item.data,
        });
        curX += w;
      }
      ry += rowHeight;
      rh = Math.max(0, rh - rowHeight);
    }
  }

  return results;
}
