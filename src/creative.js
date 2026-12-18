import * as THREE from 'three';
import * as CANNON from 'cannon-es';

/**
 * Compute signed area of a 2D polygon (positive = CCW).
 */
function signedArea2D(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

/**
 * Segment-segment intersection (excluding endpoints). Returns { x, y } or null.
 */
function segmentIntersect(a, b, c, d) {
  const rX = b.x - a.x;
  const rY = b.y - a.y;
  const sX = d.x - c.x;
  const sY = d.y - c.y;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-8) return null;

  const u = ((c.x - a.x) * rY - (c.y - a.y) * rX) / denom;
  const t = ((c.x - a.x) * sY - (c.y - a.y) * sX) / denom;

  if (t > 1e-4 && t < 1 - 1e-4 && u > 1e-4 && u < 1 - 1e-4) {
    return { x: a.x + t * rX, y: a.y + t * rY };
  }
  return null;
}

/**
 * Recursively split a self-intersecting polygon into simple (non-crossing) loops.
 */
function splitSelfIntersections(pts, depth = 0) {
  if (pts.length < 3) return [];
  if (depth > 16) return [pts];

  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // adjacent
      const c = pts[j];
      const d = pts[(j + 1) % n];
      const hit = segmentIntersect(a, b, c, d);
      if (hit) {
        // Split [0..i, hit, j+1..n-1] and [hit, i+1..j]
        const loop1 = [...pts.slice(0, i + 1), hit, ...pts.slice(j + 1)];
        const loop2 = [hit, ...pts.slice(i + 1, j + 1)];
        return [
          ...splitSelfIntersections(loop1, depth + 1),
          ...splitSelfIntersections(loop2, depth + 1),
        ];
      }
    }
  }
  return [pts];
}

/**
 * Merge multiple non-indexed BufferGeometries with matching attributes into one.
 */
function mergeBufferGeometries(geos) {
  if (geos.length === 1) return geos[0];

  let totalVerts = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;

  for (const g of geos) {
    const pos = g.attributes.position.array;
    const norm = g.attributes.normal.array;
    positions.set(pos, offset);
    normals.set(norm, offset);
    offset += pos.length;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

/**
 * Ramer-Douglas-Peucker simplification to remove redundant collinear points.
 */
function simplifyPoints(pts, epsilon = 0.02) {
  if (pts.length <= 3) return pts.slice();

  let maxDist = 0;
  let index = 0;
  const start = pts[0];
  const end = pts[pts.length - 1];
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lenSq = dx * dx + dy * dy;

  for (let i = 1; i < pts.length - 1; i++) {
    let dist;
    if (lenSq < 1e-8) {
      dist = Math.hypot(pts[i].x - start.x, pts[i].y - start.y);
    } else {
      const t = ((pts[i].x - start.x) * dx + (pts[i].y - start.y) * dy) / lenSq;
      const projX = start.x + t * dx;
      const projY = start.y + t * dy;
      dist = Math.hypot(pts[i].x - projX, pts[i].y - projY);
    }
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }

  if (maxDist > epsilon) {
    const left = simplifyPoints(pts.slice(0, index + 1), epsilon);
    const right = simplifyPoints(pts.slice(index), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [start, end];
}

/**
 * Chaikin corner-cutting smoothing for closed 2D curves.
 */
function smoothClosedCurve(pts, iterations = 1) {
  let curr = pts;
  for (let it = 0; it < iterations; it++) {
    const next = [];
    const n = curr.length;
    for (let i = 0; i < n; i++) {
      const p0 = curr[i];
      const p1 = curr[(i + 1) % n];
      next.push({ x: p0.x * 0.75 + p1.x * 0.25, y: p0.y * 0.75 + p1.y * 0.25 });
      next.push({ x: p0.x * 0.25 + p1.x * 0.75, y: p0.y * 0.25 + p1.y * 0.75 });
    }
    curr = next;
  }
  return curr;
}

/**
 * Build a centered Three.js ExtrudeGeometry from 2D points (handling self-intersections).
 */
export function buildCustomGeometry(points2D, depth = 0.6) {
  const loops = splitSelfIntersections(points2D).filter(
    (l) => l.length >= 3 && Math.abs(signedArea2D(l)) > 1e-4
  );
  const validLoops = loops.length > 0 ? loops : [points2D];

  const geos = [];
  for (const loop of validLoops) {
    const clean = signedArea2D(loop) < 0 ? loop.slice().reverse() : loop.slice();
    const shape = new THREE.Shape();
    shape.moveTo(clean[0].x, clean[0].y);
    for (let i = 1; i < clean.length; i++) {
      shape.lineTo(clean[i].x, clean[i].y);
    }
    shape.closePath();

    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: depth > 0.14,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 2,
      curveSegments: 12,
    });
    geos.push(g);
  }

  const geometry = mergeBufferGeometries(geos);
  geometry.center();
  geometry.computeBoundingBox();
  return geometry;
}

/**
 * Add accurate concave compound triangle-prism shapes to a cannon-es Body.
 */
export function addCustomPhysicsShapes(body, geometry, points2D, depth = 0.6, scale = 1) {
  const box = geometry.boundingBox;
  const cx = (box.min.x + box.max.x) / 2;
  const cy = (box.min.y + box.max.y) / 2;

  const loops = splitSelfIntersections(points2D).filter(
    (l) => l.length >= 3 && Math.abs(signedArea2D(l)) > 1e-4
  );
  const validLoops = loops.length > 0 ? loops : [points2D];
  const halfD = Math.max(0.03, (depth * scale) / 2);

  let added = 0;
  for (const loop of validLoops) {
    let centered = loop.map((p) => ({
      x: (p.x - cx) * scale,
      y: (p.y - cy) * scale,
    }));
    if (signedArea2D(centered) < 0) centered.reverse();

    const physPts = simplifyPoints(centered, 0.04 * scale);
    if (physPts.length < 3) continue;
    const vec2s = physPts.map((p) => new THREE.Vector2(p.x, p.y));
    const triangles = THREE.ShapeUtils.triangulateShape(vec2s, []);

    for (const [i0, i1, i2] of triangles) {
      const p0 = physPts[i0];
      const p1 = physPts[i1];
      const p2 = physPts[i2];

      const area2 = Math.abs((p1.x - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (p1.y - p0.y));
      if (area2 < 1e-4) continue;

      const tri = (p1.x - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (p1.y - p0.y) > 0
        ? [p0, p1, p2]
        : [p0, p2, p1];

      const vertices = [
        new CANNON.Vec3(tri[0].x, tri[0].y, halfD),
        new CANNON.Vec3(tri[1].x, tri[1].y, halfD),
        new CANNON.Vec3(tri[2].x, tri[2].y, halfD),
        new CANNON.Vec3(tri[0].x, tri[0].y, -halfD),
        new CANNON.Vec3(tri[1].x, tri[1].y, -halfD),
        new CANNON.Vec3(tri[2].x, tri[2].y, -halfD),
      ];
      const faces = [
        [0, 1, 2],
        [5, 4, 3],
        [0, 3, 4, 1],
        [1, 4, 5, 2],
        [2, 5, 3, 0],
      ];
      try {
        body.addShape(new CANNON.ConvexPolyhedron({ vertices, faces }));
        added++;
      } catch {
        // Skip degenerate prism
      }
    }
  }

  if (added === 0) {
    const size = new THREE.Vector3();
    box.getSize(size);
    body.addShape(
      new CANNON.Box(
        new CANNON.Vec3(
          Math.max(0.05, (size.x * scale) / 2),
          Math.max(0.05, (size.y * scale) / 2),
          Math.max(0.03, (size.z * scale) / 2)
        )
      )
    );
  }
}

/**
 * Interactive 2D Sketch Pad controller on an HTML5 <canvas>.
 */
export function initSketchPad(canvas, getColor, getMode) {
  const ctx = canvas.getContext('2d');
  let points = [];
  let isDrawing = false;
  let hoverPt = null;

  function syncCanvasResolution() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && Math.abs(canvas.width - rect.width) > 2) {
      canvas.width = Math.round(rect.width);
    }
  }

  function redraw() {
    syncCanvasResolution();
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 20; x < w; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 20; y < h; y += 20) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Center crosshair
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.25)';
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    if (points.length === 0) {
      ctx.fillStyle = 'rgba(214, 226, 245, 0.45)';
      ctx.font = '11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Draw a closed 2D shape here', w / 2, h / 2 - 6);
      return;
    }

    ctx.strokeStyle = getColor();
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    if (getMode() === 'polygon' && hoverPt) {
      ctx.lineTo(hoverPt.x, hoverPt.y);
    } else if (points.length > 2) {
      ctx.closePath();
      ctx.fillStyle = `${getColor()}33`;
      ctx.fill();
    }
    ctx.stroke();

    if (getMode() === 'polygon') {
      ctx.fillStyle = '#ffffff';
      for (const p of points) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    const pt = getCanvasPos(e);
    if (getMode() === 'freehand') {
      points = [pt];
      isDrawing = true;
    } else {
      points.push(pt);
    }
    redraw();
  });

  canvas.addEventListener('pointermove', (e) => {
    const pt = getCanvasPos(e);
    if (getMode() === 'freehand' && isDrawing) {
      const last = points[points.length - 1];
      const dist = Math.hypot(pt.x - last.x, pt.y - last.y);
      if (dist > 3) {
        points.push(pt);
        redraw();
      }
    } else if (getMode() === 'polygon' && points.length > 0) {
      hoverPt = pt;
      redraw();
    }
  });

  window.addEventListener('pointerup', () => {
    if (isDrawing) {
      isDrawing = false;
      redraw();
    }
  });

  canvas.addEventListener('mouseleave', () => {
    hoverPt = null;
    redraw();
  });

  redraw();

  return {
    clear() {
      points = [];
      hoverPt = null;
      redraw();
    },
    redraw,
    getWorldPoints() {
      if (points.length < 3) return null;
      const w = canvas.width;
      const h = canvas.height;
      const scale = 2.6 / Math.max(w, h);
      const raw = points.map((p) => ({
        x: (p.x - w / 2) * scale,
        y: (h / 2 - p.y) * scale,
      }));

      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of raw) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      let centered = raw.map((p) => ({ x: p.x - cx, y: p.y - cy }));

      if (getMode() === 'freehand') {
        centered = simplifyPoints(centered, 0.025);
        centered = smoothClosedCurve(centered, 1);
      }
      return centered.length >= 3 ? centered : null;
    },
  };
}
