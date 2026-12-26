import type {
  BoardElement,
  Point,
  ShapeElement,
  StrokeElement,
} from '../types/notes';

export const A4_PAGE_WIDTH = 794;
export const A4_PAGE_HEIGHT = 1123;
export const A4_PAGE_GAP = 40;

export type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se';

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function getPageBounds(pageIndex: number): BoundingBox {
  return {
    x: 0,
    y: pageIndex * (A4_PAGE_HEIGHT + A4_PAGE_GAP),
    width: A4_PAGE_WIDTH,
    height: A4_PAGE_HEIGHT,
  };
}

export function rotatePointAround(
  px: number,
  py: number,
  cx: number,
  cy: number,
  angleDeg: number
): Point {
  if (!angleDeg) return { x: px, y: py };
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = px - cx;
  const dy = py - cy;
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  };
}

export function pointInBounds(
  px: number,
  py: number,
  box: BoundingBox,
  padding = 0
): boolean {
  return (
    px >= box.x - padding &&
    px <= box.x + box.width + padding &&
    py >= box.y - padding &&
    py <= box.y + box.height + padding
  );
}

export function pointsToSmoothSvgPath(points: Point[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x.toFixed(2)} ${p.y.toFixed(2)} L ${(p.x + 0.1).toFixed(2)} ${(
      p.y + 0.1
    ).toFixed(2)}`;
  }
  if (points.length === 2) {
    return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)} L ${points[1].x.toFixed(
      2
    )} ${points[1].y.toFixed(2)}`;
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = (curr.x + next.x) / 2;
    const midY = (curr.y + next.y) / 2;
    d += ` Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} ${midX.toFixed(
      2
    )} ${midY.toFixed(2)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
  return d;
}

/**
 * Given endpoints (x1, y1) and (x2, y2) and a point (mx, my) that lies ON the curve
 * at t = 0.5, computes the quadratic Bézier control point C such that B(0.5) = M.
 */
export function getQuadraticControlPoint(shape: ShapeElement): Point {
  const mx = shape.mx ?? (shape.x1 + shape.x2) / 2;
  const my = shape.my ?? (shape.y1 + shape.y2) / 2;
  return {
    x: 2 * mx - 0.5 * (shape.x1 + shape.x2),
    y: 2 * my - 0.5 * (shape.y1 + shape.y2),
  };
}

export function distanceToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(px - ax, py - ay);
  }
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return Math.hypot(px - projX, py - projY);
}

export function strokeIntersectsCircle(
  stroke: StrokeElement,
  cx: number,
  cy: number,
  radius: number
): boolean {
  const pts = stroke.points;
  if (pts.length === 0) return false;
  const threshold = radius + stroke.size / 2;

  if (pts.length === 1) {
    return Math.hypot(cx - pts[0].x, cy - pts[0].y) <= threshold;
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const dist = distanceToSegment(
      cx,
      cy,
      pts[i].x,
      pts[i].y,
      pts[i + 1].x,
      pts[i + 1].y
    );
    if (dist <= threshold) return true;
  }
  return false;
}

function sampleCurvePoints(shape: ShapeElement, steps = 24): Point[] {
  const ctrl = getQuadraticControlPoint(shape);
  const pts: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: mt * mt * shape.x1 + 2 * mt * t * ctrl.x + t * t * shape.x2,
      y: mt * mt * shape.y1 + 2 * mt * t * ctrl.y + t * t * shape.y2,
    });
  }
  return pts;
}

function hitTestCurve(
  shape: ShapeElement,
  px: number,
  py: number,
  tolerance: number
): boolean {
  const pts = sampleCurvePoints(shape, 24);
  for (let i = 0; i < pts.length - 1; i++) {
    if (
      distanceToSegment(
        px,
        py,
        pts[i].x,
        pts[i].y,
        pts[i + 1].x,
        pts[i + 1].y
      ) <= tolerance
    ) {
      return true;
    }
  }
  return false;
}

function hitTestEllipsePerimeter(
  shape: ShapeElement,
  px: number,
  py: number,
  tolerance: number
): boolean {
  const rx = Math.max(1, shape.width / 2);
  const ry = Math.max(1, shape.height / 2);
  const ecx = shape.x + rx;
  const ecy = shape.y + ry;
  const steps = 48;

  let prevX = ecx + rx;
  let prevY = ecy;
  for (let i = 1; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const currX = ecx + rx * Math.cos(theta);
    const currY = ecy + ry * Math.sin(theta);
    if (distanceToSegment(px, py, prevX, prevY, currX, currY) <= tolerance) {
      return true;
    }
    prevX = currX;
    prevY = currY;
  }
  return false;
}

/**
 * Vector eraser collision check: supports freehand strokes AND all geometric shapes
 * (lines, quadratic Bézier curves, circles, and ovals via perimeter sampling).
 */
export function elementIntersectsEraser(
  el: BoardElement,
  cx: number,
  cy: number,
  radius: number
): boolean {
  if (el.type === 'image' && el.locked) {
    return false;
  }

  if (el.type === 'stroke') {
    return strokeIntersectsCircle(el, cx, cy, radius);
  }

  if (el.type === 'shape') {
    const threshold = radius + el.strokeWidth / 2;
    if (el.shapeKind === 'line') {
      return distanceToSegment(cx, cy, el.x1, el.y1, el.x2, el.y2) <= threshold;
    }
    if (el.shapeKind === 'curve') {
      return hitTestCurve(el, cx, cy, threshold);
    }
    return hitTestEllipsePerimeter(el, cx, cy, threshold);
  }

  return false;
}

export function getElementBounds(el: BoardElement): BoundingBox {
  if (el.type === 'sticky' || el.type === 'image') {
    return { x: el.x, y: el.y, width: el.width, height: el.height };
  }

  if (el.type === 'shape') {
    if (el.shapeKind === 'circle' || el.shapeKind === 'oval') {
      return { x: el.x, y: el.y, width: el.width, height: el.height };
    }
    if (el.shapeKind === 'curve') {
      const pts = sampleCurvePoints(el, 20);
      let minX = pts[0].x;
      let maxX = pts[0].x;
      let minY = pts[0].y;
      let maxY = pts[0].y;
      for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const pad = el.strokeWidth / 2 + 2;
      return {
        x: minX - pad,
        y: minY - pad,
        width: Math.max(10, maxX - minX + pad * 2),
        height: Math.max(10, maxY - minY + pad * 2),
      };
    }
    const minX = Math.min(el.x1, el.x2);
    const maxX = Math.max(el.x1, el.x2);
    const minY = Math.min(el.y1, el.y2);
    const maxY = Math.max(el.y1, el.y2);
    const pad = el.strokeWidth / 2 + 2;
    return {
      x: minX - pad,
      y: minY - pad,
      width: Math.max(10, maxX - minX + pad * 2),
      height: Math.max(10, maxY - minY + pad * 2),
    };
  }

  // Stroke bounding box
  if (el.points.length === 0) {
    return { x: 0, y: 0, width: 10, height: 10 };
  }
  let minX = el.points[0].x;
  let maxX = el.points[0].x;
  let minY = el.points[0].y;
  let maxY = el.points[0].y;
  for (const p of el.points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const pad = el.size / 2 + 2;
  return {
    x: minX - pad,
    y: minY - pad,
    width: Math.max(12, maxX - minX + pad * 2),
    height: Math.max(12, maxY - minY + pad * 2),
  };
}

export function boundsIntersect(a: BoundingBox, b: BoundingBox): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

export function getGroupBounds(elements: BoardElement[]): BoundingBox | null {
  if (elements.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of elements) {
    const b = getElementBounds(el);
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
  }

  return {
    x: minX,
    y: minY,
    width: Math.max(12, maxX - minX),
    height: Math.max(12, maxY - minY),
  };
}

export function hitTestElements(
  elements: BoardElement[],
  wx: number,
  wy: number,
  zoom: number
): BoardElement | null {
  const baseTol = 8 / zoom;

  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];

    if (el.type === 'image' && el.locked) {
      continue;
    }

    if (el.type === 'sticky') {
      if (
        wx >= el.x &&
        wx <= el.x + el.width &&
        wy >= el.y &&
        wy <= el.y + el.height
      ) {
        return el;
      }
      continue;
    }

    if (el.type === 'image') {
      const rot = el.rotation ?? 0;
      const cx = el.x + el.width / 2;
      const cy = el.y + el.height / 2;
      const local = rot ? rotatePointAround(wx, wy, cx, cy, -rot) : { x: wx, y: wy };
      if (
        local.x >= el.x &&
        local.x <= el.x + el.width &&
        local.y >= el.y &&
        local.y <= el.y + el.height
      ) {
        return el;
      }
      continue;
    }

    if (el.type === 'shape') {
      const tol = Math.max(baseTol, el.strokeWidth / 2 + 5 / zoom);
      if (el.shapeKind === 'line') {
        if (distanceToSegment(wx, wy, el.x1, el.y1, el.x2, el.y2) <= tol) {
          return el;
        }
      } else if (el.shapeKind === 'curve') {
        if (hitTestCurve(el, wx, wy, tol)) {
          return el;
        }
      } else {
        const rx = el.width / 2;
        const ry = el.height / 2;
        if (rx > 0 && ry > 0) {
          const cx = el.x + rx;
          const cy = el.y + ry;
          const norm =
            ((wx - cx) * (wx - cx)) / ((rx + tol) * (rx + tol)) +
            ((wy - cy) * (wy - cy)) / ((ry + tol) * (ry + tol));
          if (norm <= 1) {
            return el;
          }
        }
      }
      continue;
    }

    if (el.type === 'stroke') {
      const bounds = getElementBounds(el);
      if (
        wx < bounds.x - baseTol ||
        wx > bounds.x + bounds.width + baseTol ||
        wy < bounds.y - baseTol ||
        wy > bounds.y + bounds.height + baseTol
      ) {
        continue;
      }
      if (strokeIntersectsCircle(el, wx, wy, baseTol)) {
        return el;
      }
    }
  }

  return null;
}

export function translateElement(
  el: BoardElement,
  dx: number,
  dy: number
): BoardElement {
  if (el.type === 'sticky' || el.type === 'image') {
    return { ...el, x: el.x + dx, y: el.y + dy };
  }
  if (el.type === 'shape') {
    if (el.shapeKind === 'circle' || el.shapeKind === 'oval') {
      return { ...el, x: el.x + dx, y: el.y + dy };
    }
    return {
      ...el,
      x1: el.x1 + dx,
      y1: el.y1 + dy,
      x2: el.x2 + dx,
      y2: el.y2 + dy,
      mx: (el.mx ?? (el.x1 + el.x2) / 2) + dx,
      my: (el.my ?? (el.y1 + el.y2) / 2) + dy,
    };
  }
  return {
    ...el,
    points: el.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
  };
}

export function resizeElementCorner(
  initial: BoardElement,
  corner: ResizeCorner,
  wx: number,
  wy: number
): BoardElement {
  const bounds = getElementBounds(initial);
  const anchorX =
    corner === 'nw' || corner === 'sw' ? bounds.x + bounds.width : bounds.x;
  const anchorY =
    corner === 'nw' || corner === 'ne' ? bounds.y + bounds.height : bounds.y;

  const minSize =
    initial.type === 'sticky' ? 120 : initial.type === 'image' ? 48 : 24;

  let newW = Math.max(minSize, Math.abs(wx - anchorX));
  let newH = Math.max(minSize, Math.abs(wy - anchorY));

  if (initial.type === 'image' && initial.aspectRatio > 0) {
    newH = Math.max(24, newW / initial.aspectRatio);
  } else if (initial.type === 'shape' && initial.shapeKind === 'circle') {
    const side = Math.max(newW, newH);
    newW = side;
    newH = side;
  }

  const newX =
    corner === 'nw' || corner === 'sw' ? anchorX - newW : anchorX;
  const newY =
    corner === 'nw' || corner === 'ne' ? anchorY - newH : anchorY;

  if (initial.type === 'sticky' || initial.type === 'image') {
    return { ...initial, x: newX, y: newY, width: newW, height: newH };
  }

  if (
    initial.type === 'shape' &&
    (initial.shapeKind === 'circle' || initial.shapeKind === 'oval')
  ) {
    return { ...initial, x: newX, y: newY, width: newW, height: newH };
  }

  if (initial.type === 'stroke') {
    const scaleX = bounds.width > 1 ? newW / bounds.width : 1;
    const scaleY = bounds.height > 1 ? newH / bounds.height : 1;
    return {
      ...initial,
      points: initial.points.map((p) => ({
        x: newX + (p.x - bounds.x) * scaleX,
        y: newY + (p.y - bounds.y) * scaleY,
      })),
    };
  }

  return initial;
}

export async function fileToOptimizedImageBlob(
  file: File
): Promise<{ blob: Blob; mimeType: string; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Imagen no válida'));
      image.src = objectUrl;
    });

    const maxDim = 1500;
    let targetW = img.naturalWidth || 320;
    let targetH = img.naturalHeight || 240;

    if (targetW > maxDim || targetH > maxDim) {
      const ratio = Math.min(maxDim / targetW, maxDim / targetH);
      targetW = Math.round(targetW * ratio);
      targetH = Math.round(targetH * ratio);
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/webp', 0.88)
        );
        if (compressed) {
          return {
            blob: compressed,
            mimeType: compressed.type || 'image/webp',
            width: targetW,
            height: targetH,
          };
        }
      }
    }

    return {
      blob: file,
      mimeType: file.type || 'image/png',
      width: targetW,
      height: targetH,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function fileToOptimizedDataUrl(
  file: File
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const rawUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const maxDim = 1500;
        let targetW = img.naturalWidth || 320;
        let targetH = img.naturalHeight || 240;

        if (targetW > maxDim || targetH > maxDim) {
          const ratio = Math.min(maxDim / targetW, maxDim / targetH);
          targetW = Math.round(targetW * ratio);
          targetH = Math.round(targetH * ratio);
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, targetW, targetH);
            resolve({
              dataUrl: canvas.toDataURL('image/webp', 0.88),
              width: targetW,
              height: targetH,
            });
            return;
          }
        }

        resolve({ dataUrl: rawUrl, width: targetW, height: targetH });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}
