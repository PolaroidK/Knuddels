/** Zwei vollständige 45°-Segmente in tatsächlich freien Materialflächen. */
export function workshopLines(width, height, rectangles, { edge = 6, padding = 8, minimum = 14, radius = 24 } = {}) {
  if (width <= edge * 2 || height <= edge * 2) return [];
  const candidates = [];
  const blocked = rectangles.map(r => ({ left: r.left - padding, right: r.right + padding,
    top: r.top - padding, bottom: r.bottom + padding }));
  const intercepts = new Set();
  for (let c = edge * 2; c <= width + height - edge * 2; c += 4) intercepts.add(c);
  for (const r of blocked) for (const c of [r.left + r.top - 1, r.right + r.bottom + 1]) intercepts.add(c);
  for (const c of intercepts) {
    let top = Math.max(edge, c - width + edge), bottom = Math.min(height - edge, c - edge);
    const inside = y => {
      const x = c-y, r = Math.min(radius,width/2,height/2);
      if ((x >= r && x <= width-r) || (y >= r && y <= height-r)) return true;
      return Math.hypot(x < r ? x-r : x-width+r, y < r ? y-r : y-height+r) <= r-edge;
    };
    const middle = (top+bottom)/2;
    if (!inside(middle)) continue;
    if (!inside(top)) { let a=top,b=middle; for(let i=0;i<16;i++){const m=(a+b)/2;if(inside(m))b=m;else a=m;}top=b; }
    if (!inside(bottom)) { let a=middle,b=bottom; for(let i=0;i<16;i++){const m=(a+b)/2;if(inside(m))a=m;else b=m;}bottom=a; }
    if (bottom - top < minimum) continue;
    const cuts = blocked.map(r => [Math.max(top, r.top, c - r.right), Math.min(bottom, r.bottom, c - r.left)])
      .filter(([a,b]) => b > a).sort((a,b) => a[0] - b[0]);
    let cursor = top;
    for (const [a,b] of [...cuts, [bottom,bottom]]) {
      if (a - cursor >= minimum) candidates.push({ x: c - a, y: cursor, span: a - cursor, c });
      cursor = Math.max(cursor, b);
    }
  }
  const selected = [];
  for (const target of [width * .22, width * .78]) {
    const side = target < width / 2 ? -1 : 1;
    const available = candidates.filter(line => (line.x + line.span / 2 - width / 2) * side >= width * .02 &&
      selected.every(other => Math.abs(other.c - line.c) / Math.SQRT2 >= 16));
    const score = line => line.span - Math.abs(line.x + line.span / 2 - target) * .16;
    available.sort((a,b) => score(b) - score(a));
    if (available.length) selected.push(available[0]);
  }
  return selected;
}
