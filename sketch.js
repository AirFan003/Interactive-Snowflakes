// Portrait elastic photogram snowflake network
// Sequential clusters, pseudo-3D, breathing scale, and click-to-spawn clusters.

let symmetry = 6;
let angle = 360 / symmetry;

let snowflakes = [];
let connections = [];

// base palette
let baseHues = [190, 140, 210, 320]; // blues, greens, violets, magenta-ish
let hueJitter = 15;
let baseSat = 30;
let satJitter = 18;
let baseBri = 92;
let briJitter = 10;

// sequential activation for initial flakes only
let nextActivateIndex = 0;
let activationInterval = 90; // frames between new flakes
let lastActivationFrame = 0;

// used to pass visibility/depth into dot drawing
let currentFlakeVisibility = 1;

function setup() {
  // PORTRAIT MODE
  createCanvas(600, 900);
  angleMode(DEGREES);
  colorMode(HSB, 360, 100, 100, 100);
  noStroke();

  snowflakes = [];
  connections = [];

  let coreFlakes = 10;
  let outerFlakes = 5;

  // --- CORE CLUSTERS (with vertical hierarchy) ---
  for (let i = 0; i < coreFlakes; i++) {
    // assign band: top / middle / bottom
    let band = floor(map(i, 0, coreFlakes, 0, 3)); // 0,1,2
    let cx = random(-130, 130);
    let cy;

    let scaleFactor;
    if (band === 0) {          // top band
      cy = random(-300, -140);
      scaleFactor = random(0.8, 1.1);
    } else if (band === 1) {   // middle band
      cy = random(-80, 80);
      scaleFactor = random(0.7, 1.0);
    } else {                   // bottom band
      cy = random(140, 300);
      scaleFactor = random(0.8, 1.1);
    }

    let baseHue = random(baseHues);
    let flake = createSnowflakeObject(cx, cy, scaleFactor, baseHue);
    flake.fromSetup = true; // mark as original

    // avoid initial overlaps (tight but separate)
    let attempts = 0;
    while (attempts < 100) {
      let overlapping = false;
      for (let other of snowflakes) {
        let d = dist(flake.cx, flake.cy, other.cx, other.cy);
        if (d < flake.radius + other.radius + 10) {
          overlapping = true;
          break;
        }
      }
      if (!overlapping) break;
      // re-roll within same band
      cx = random(-130, 130);
      if (band === 0) cy = random(-300, -140);
      else if (band === 1) cy = random(-80, 80);
      else cy = random(140, 300);
      flake.cx = cx;
      flake.cy = cy;
      attempts++;
    }

    initFlakeSegments(flake);
    snowflakes.push(flake);
  }

  // --- OUTER SMALL CLUSTERS (halo around) ---
  for (let k = 0; k < outerFlakes; k++) {
    let angleDeg = random(360);
    let r = random(260, 350); // further from center
    let cx = r * cos(angleDeg);
    let cy = r * sin(angleDeg) * 0.9; // squashed a bit vertically

    let scaleFactor = random(0.45, 0.7); // smaller
    let baseHue = random(baseHues);
    let flake = createSnowflakeObject(cx, cy, scaleFactor, baseHue);
    flake.fromSetup = true; // original halo flake

    // avoid overlapping existing
    let attempts = 0;
    while (attempts < 100) {
      let overlapping = false;
      for (let other of snowflakes) {
        let d = dist(flake.cx, flake.cy, other.cx, other.cy);
        if (d < flake.radius + other.radius + 8) {
          overlapping = true;
          break;
        }
      }
      if (!overlapping) break;
      angleDeg = random(360);
      r = random(260, 350);
      cx = r * cos(angleDeg);
      cy = r * sin(angleDeg) * 0.9;
      flake.cx = cx;
      flake.cy = cy;
      attempts++;
    }

    initFlakeSegments(flake);
    snowflakes.push(flake);
  }

  createConnections();

  // sequential activation setup: all inactive at start
  for (let flake of snowflakes) {
    flake.active = false;
    flake.visibility = 0;
  }
  if (snowflakes.length > 0) {
    snowflakes[0].active = true; // first one starts
    snowflakes[0].visibility = 0;
    nextActivateIndex = 1;
    lastActivationFrame = 0;
  }
}

function draw() {
  background(10);
  translate(width / 2, height / 2);

  updateActivation();

  // --- spring tension between snowflakes ---
  applySpringForces();

  // central pull + damping + position update
  for (let flake of snowflakes) {
    // physics runs for all so layout is stable,
    // but only actives are visible.

    // stronger central pull for ongoing dynamic motion
    let centK = 0.0016;
    flake.vx += -flake.cx * centK;
    flake.vy += -flake.cy * centK;

    // slight Perlin jitter so system never fully settles
    let t = frameCount * 0.01 + flake.noiseOffset;
    flake.vx += (noise(t, 0) - 0.5) * 0.08;
    flake.vy += (noise(0, t) - 0.5) * 0.08;

    // light damping
    flake.vx *= 0.9;
    flake.vy *= 0.9;

    // speed cap
    let speed = sqrt(flake.vx * flake.vx + flake.vy * flake.vy);
    let maxSpeed = 2.0;
    if (speed > maxSpeed) {
      flake.vx = (flake.vx / speed) * maxSpeed;
      flake.vy = (flake.vy / speed) * maxSpeed;
    }

    flake.cx += flake.vx;
    flake.cy += flake.vy;

    // fade in visibility for active flakes
    if (flake.active && flake.visibility < 1) {
      flake.visibility = min(1, flake.visibility + 0.02);
    }
  }

  // --- hard collision resolution: tight + bouncy ---
  resolveCollisions();

  // --- subtle solid/dotted/wavy connection lines ---
  drawConnectionLines();

  // --- draw each snowflake ---
  for (let flake of snowflakes) {
    if (!flake.active || flake.visibility <= 0) continue;

    // pseudo-3D depth animation
    let depth = flake.hasDepth
      ? sin(frameCount * flake.depthSpeed + flake.depthPhase)
      : 0;

    let depthScale = map(depth, -1, 1, 0.7, 1.25);
    let depthBright = map(depth, -1, 1, 0.7, 1.05);

    // small orbit in screen space to feel like revolving in 3D
    let orbitX = 0;
    let orbitY = 0;
    if (flake.hasDepth && flake.orbitRadius > 0) {
      let orbitAngle = frameCount * flake.orbitSpeed + flake.orbitPhase;
      orbitX = cos(orbitAngle) * flake.orbitRadius;
      orbitY = sin(orbitAngle) * flake.orbitRadius * 0.6;
    }

    currentFlakeVisibility = flake.visibility * depthBright;

    // --- GROWTH-DEPENDENT PULSE / BOUNCE ---

    // how “grown” is this flake overall? (0 = just born, 1 = fully grown)
    let avgProg = 1;
    if (flake.segments.length > 0) {
      let sumProg = 0;
      for (let s of flake.segments) {
        sumProg += s.progress;
      }
      avgProg = sumProg / flake.segments.length;
      avgProg = constrain(avgProg, 0, 1);
    }

    // larger bounce when still growing, calmer when mature
    let amp = lerp(flake.pulseBaseAmp, 0.05, avgProg);
    let pulse =
      1 + sin(frameCount * flake.pulseSpeed + flake.pulsePhase) * amp;

    push();
    translate(flake.cx + orbitX, flake.cy + orbitY);
    // base scale * depth scaling * pulsing scale
    scale(flake.scale * depthScale * pulse);

    // rotation / wobble
    let wobble = sin((frameCount + flake.wobbleOffset) * 0.025) * 0.6;
    flake.globalRotation += flake.rotationSpeed;
    rotate(flake.globalRotation + wobble);

    // grow segments
    for (let s of flake.segments) {
      if (s.progress < 1) {
        s.progress = min(1, s.progress + s.growSpeed);
      }
    }

    // draw segments with imperfect symmetry
    for (let s of flake.segments) {
      for (let i = 0; i < symmetry; i++) {
        let armNoise = noise(s.seed + i * 0.37);
        let jitter = map(
          armNoise,
          0,
          1,
          -flake.angleJitter,
          flake.angleJitter
        );

        if (armNoise < flake.skipThreshold) continue;

        let scaleNoise = noise(s.seed + 100 + i * 0.51);
        let armScale =
          1 + map(scaleNoise, 0, 1, -flake.armScaleJitter, flake.armScaleJitter);

        push();
        rotate(i * angle + s.depth * 0.15 + jitter);
        scale(armScale);

        drawDottedSegment(s); // photogram-style

        let mirrorNoise = noise(s.seed + 200 + i * 0.73);
        if (mirrorNoise > 0.22) {
          push();
          scale(1, -1);
          drawDottedSegment(s);
          pop();
        }

        pop();
      }
    }

    // occasional branching
    if (frameCount % flake.growthInterval === 0) {
      growSnowflake(flake);
    }

    pop();
  }
}

// ------------------------------------------------------------
// ACTIVATION LOGIC (only for original flakes)
// ------------------------------------------------------------

function updateActivation() {
  // Walk forward until we find a setup flake to activate,
  // or run out of flakes.
  while (nextActivateIndex < snowflakes.length) {
    let flake = snowflakes[nextActivateIndex];

    // Skip flakes that were created by user interaction
    if (!flake.fromSetup) {
      nextActivateIndex++;
      continue;
    }

    if (frameCount - lastActivationFrame >= activationInterval) {
      flake.active = true;
      flake.visibility = 0;
      lastActivationFrame = frameCount;
      nextActivateIndex++;
    }
    break; // either activated one, or waiting for interval
  }
}

// ------------------------------------------------------------
// SNOWFLAKE OBJECT & SEGMENTS
// ------------------------------------------------------------

function createSnowflakeObject(cx, cy, scaleFactor, baseHue) {
  let maxRadiusLocal = 130;
  let radius = maxRadiusLocal * scaleFactor * 0.65; // tight packing

  return {
    cx,
    cy,
    vx: random(-0.7, 0.7),
    vy: random(-0.7, 0.7),
    scale: scaleFactor,
    baseHue,
    radius,
    maxRadius: maxRadiusLocal,
    maxDepth: 4,
    minLen: 10,
    growthInterval: int(random(45, 75)),
    globalRotation: random(360),
    rotationSpeed: random(0.045, 0.08),
    wobbleOffset: random(1000),
    noiseOffset: random(1000),
    // symmetry noise
    angleJitter: 4,
    skipThreshold: 0.12,
    armScaleJitter: 0.18,
    // photogram-style opacity factor (per flake)
    opacityFactor: random(0.7, 1.3),
    // activation
    active: true,
    visibility: 1,
    // pseudo-3D properties
    hasDepth: random() < 0.7,
    depthPhase: random(TWO_PI),
    depthSpeed: random(0.01, 0.03),
    orbitRadius: random() < 0.6 ? random(6, 18) : 0,
    orbitSpeed: random(0.005, 0.015),
    orbitPhase: random(TWO_PI),

    // pulse / bounce as the flake grows
    pulseSpeed: random(0.8, 1.4),     // how fast this flake “breathes”
    pulsePhase: random(360),          // offset so they’re not in sync
    pulseBaseAmp: random(0.15, 0.3),  // max extra scale for the bounce

    fromSetup: false, // default; overridden in setup for initial flakes

    segments: []
  };
}

function initFlakeSegments(flake) {
  let numSeeds = 3;
  for (let i = 0; i < numSeeds; i++) {
    let baseLen = random(50, 75);
    let dir = random(-15, 15);
    let sx = 0;
    let sy = 0;
    let ex = sx + baseLen * sin(dir);
    let ey = sy - baseLen * cos(dir);

    flake.segments.push(makeSegment(sx, sy, ex, ey, 0, flake));
  }
}

function makeSegment(x1, y1, x2, y2, depth, flake) {
  return {
    x1,
    y1,
    x2,
    y2,
    depth,
    branched: false,

    dotSpacing: random(4.5, 7.0),
    dotBaseRadius: random(0.7, 1.1),
    jitterAmp: random(0.25, 0.6) * (1 + depth * 0.1),
    seed: random(1000),

    hue: (flake.baseHue + random(-hueJitter, hueJitter) + 360) % 360,
    sat: constrain(baseSat + random(-satJitter, satJitter), 0, 100),
    bri: constrain(baseBri + random(-briJitter, briJitter), 0, 100),

    // base alpha for this segment
    alpha: random(45, 80),
    // additional opacity factor inherited from the flake, plus noise
    opacityFactor: flake.opacityFactor * random(0.8, 1.2),

    progress: 0.01,
    growSpeed: random(0.003, 0.006) / (1 + depth * 0.4)
  };
}

// ------------------------------------------------------------
// PHOTOGRAM-STYLE DOTTED SEGMENT
// ------------------------------------------------------------

function drawDottedSegment(s) {
  let { x1, y1, x2, y2, progress } = s;

  let p = 1 - (1 - progress) ** 2; // ease-out
  let dxFull = x2 - x1;
  let dyFull = y2 - y1;
  let curX2 = x1 + dxFull * p;
  let curY2 = y1 + dyFull * p;

  let dx = curX2 - x1;
  let dy = curY2 - y1;
  let len = sqrt(dx * dx + dy * dy);
  if (len < 0.5) return;

  let nDots = max(2, floor(len / s.dotSpacing));

  let prevPx = null;
  let prevPy = null;

  // photogram: additive blending, halos + bright cores
  push();
  blendMode(ADD);

  for (let i = 0; i < nDots; i++) {
    let t = i / (nDots - 1);
    let baseX = x1 + dx * t;
    let baseY = y1 + dy * t;

    let n1 = noise(s.seed + i * 0.2);
    let n2 = noise(s.seed + i * 0.2 + 100);
    let jitter = s.jitterAmp * (0.15 + 0.7 * t);

    let px = baseX + (n1 - 0.5) * 2 * jitter;
    let py = baseY + (n2 - 0.5) * 2 * jitter;

    // radius grows slightly outward
    let r = s.dotBaseRadius * (0.9 + 0.8 * t);

    let localBri = constrain(s.bri + map(t, 0, 1, -5, 8), 0, 100);

    // alpha modulated by position + noise + segment opacity factor
    let noiseAlpha = noise(s.seed + 50 + i * 0.15);
    let baseAlpha = s.alpha * (0.5 + 0.5 * t);
    let localAlpha =
      baseAlpha * (0.6 + 0.7 * noiseAlpha) * s.opacityFactor * currentFlakeVisibility;
    localAlpha = constrain(localAlpha, 5, 100);

    // OUTER HALO (soft, low-opacity, slightly larger)
    noStroke();
    fill(s.hue, s.sat * 0.6, localBri * 0.85, localAlpha * 0.4);
    circle(px, py, r * 3.0);

    // INNER CORE (bright, sharper)
    fill(s.hue, s.sat, localBri, localAlpha * 1.1);
    circle(px, py, r * 1.5);

    // occasional faint connective streaks between neighbors
    if (prevPx !== null && random() < 0.15) {
      stroke(s.hue, s.sat * 0.7, localBri, localAlpha * 0.35);
      strokeWeight(r * 0.5);
      line(prevPx, prevPy, px, py);
      noStroke();
    }

    prevPx = px;
    prevPy = py;
  }

  blendMode(BLEND);
  pop();
}

// ------------------------------------------------------------
// GROWTH PER SNOWFLAKE
// ------------------------------------------------------------

function growSnowflake(flake) {
  let candidates = flake.segments.filter(
    s => !s.branched && s.depth < flake.maxDepth && s.progress >= 1
  );
  if (candidates.length === 0) return;

  let parent = random(candidates);

  let { x1, y1, x2, y2, depth } = parent;
  let dx = x2 - x1;
  let dy = y2 - y1;
  let len = sqrt(dx * dx + dy * dy);

  if (len < flake.minLen) {
    parent.branched = true;
    return;
  }

  let ux = dx / len;
  let uy = dy / len;
  let px = -uy;
  let py = ux;

  let numChildren = floor(random(1, 3));

  for (let i = 0; i < numChildren; i++) {
    let pos = random(0.2, 0.95);
    let bx = x1 + dx * pos;
    let by = y1 + dy * pos;

    let mode = random();
    let baseAngle = mode < 0.6 ? random(20, 40) : random(60, 100);
    let side = random([1, -1]);
    let theta = baseAngle * side;

    let c = cos(theta);
    let s = sin(theta);

    let dirx = ux * c + px * s;
    let diry = uy * c + py * s;

    let branchLenFactor = random(0.4, 0.85);
    let blen = len * branchLenFactor;

    if (blen > flake.minLen) {
      let cx = bx + dirx * blen;
      let cy = by + diry * blen;

      if (dist(0, 0, cx, cy) < flake.maxRadius) {
        flake.segments.push(
          makeSegment(bx, by, cx, cy, depth + 1, flake)
        );
      }
    }
  }

  if (random() < 0.3 && depth < flake.maxDepth) {
    let extFactor = random(0.3, 0.6);
    let exLen = len * extFactor;

    if (exLen > flake.minLen) {
      let ex1 = x2;
      let ey1 = y2;
      let ex2 = ex1 + ux * exLen;
      let ey2 = ey1 + uy * exLen;

      if (dist(0, 0, ex2, ey2) < flake.maxRadius) {
        flake.segments.push(
          makeSegment(ex1, ey1, ex2, ey2, depth + 1, flake)
        );
      }
    }
  }

  parent.branched = true;
}

// ------------------------------------------------------------
// CONNECTION GRAPH & SPRING FORCES
// ------------------------------------------------------------

function createConnections() {
  connections = [];
  let kNearest = 4;

  for (let i = 0; i < snowflakes.length; i++) {
    let dists = [];
    for (let j = 0; j < snowflakes.length; j++) {
      if (i === j) continue;
      let d = dist(
        snowflakes[i].cx,
        snowflakes[i].cy,
        snowflakes[j].cx,
        snowflakes[j].cy
      );
      dists.push({ j, d });
    }
    dists.sort((a, b) => a.d - b.d);

    for (let n = 0; n < min(kNearest, dists.length); n++) {
      let j = dists[n].j;
      if (j < i) continue;
      let d = dists[n].d;

      let minRest = snowflakes[i].radius + snowflakes[j].radius + 10;
      let restLength = max(minRest, d + random(-15, 20));

      let hue = (snowflakes[i].baseHue + snowflakes[j].baseHue) * 0.5;

      // three styles now: solid, dotted, wavy
      let r = random();
      let style;
      if (r < 0.35) style = "solid";
      else if (r < 0.7) style = "dotted";
      else style = "wavy";

      // phase for animated wavy lines
      let phase = random(TWO_PI);

      connections.push({ i, j, restLength, hue, style, phase });
    }
  }
}

function applySpringForces() {
  let k = 0.005; // elastic

  for (let c of connections) {
    let a = snowflakes[c.i];
    let b = snowflakes[c.j];

    let dx = b.cx - a.cx;
    let dy = b.cy - a.cy;
    let d = sqrt(dx * dx + dy * dy) || 0.0001;

    let diff = d - c.restLength;
    let force = k * diff;

    let fx = (dx / d) * force;
    let fy = (dy / d) * force;

    a.vx += fx;
    a.vy += fy;
    b.vx -= fx;
    b.vy -= fy;
  }
}

// HARD COLLISIONS: prevent overlap + bounce
function resolveCollisions() {
  let margin = 4;

  for (let i = 0; i < snowflakes.length; i++) {
    for (let j = i + 1; j < snowflakes.length; j++) {
      let a = snowflakes[i];
      let b = snowflakes[j];

      let dx = b.cx - a.cx;
      let dy = b.cy - a.cy;
      let d = sqrt(dx * dx + dy * dy);

      let minDist = a.radius + b.radius + margin;

      if (d > 0 && d < minDist) {
        let overlap = minDist - d;
        let nx = dx / d;
        let ny = dy / d;

        // push apart equally
        a.cx -= nx * overlap * 0.5;
        a.cy -= ny * overlap * 0.5;
        b.cx += nx * overlap * 0.5;
        b.cy += ny * overlap * 0.5;

        // bounce
        let relVx = b.vx - a.vx;
        let relVy = b.vy - a.vy;
        let relN = relVx * nx + relVy * ny;

        if (relN < 0) {
          let bounce = -relN * 1.1;
          let impulseX = nx * bounce;
          let impulseY = ny * bounce;

          a.vx -= impulseX * 0.5;
          a.vy -= impulseY * 0.5;
          b.vx += impulseX * 0.5;
          b.vy += impulseY * 0.5;
        }
      }
    }
  }
}

// ------------------------------------------------------------
// CONNECTION DRAWING (solid / dotted / wavy)
// ------------------------------------------------------------

function drawConnectionLines() {
  for (let c of connections) {
    let a = snowflakes[c.i];
    let b = snowflakes[c.j];

    // only draw between visible/active flakes
    let vis = min(a.visibility || 0, b.visibility || 0);
    if (!a.active || !b.active || vis <= 0) continue;

    let d = dist(a.cx, a.cy, b.cx, b.cy);
    let strength = constrain(d / c.restLength, 0.5, 1.5);

    let baseAlpha = 12 * vis; // scale by visibility

    if (c.style === "solid") {
      stroke(c.hue, baseSat * 0.75, 85, baseAlpha + 20 * abs(strength - 1));
      strokeWeight(0.8 + 0.6 * abs(strength - 1));
      line(a.cx, a.cy, b.cx, b.cy);
      noStroke();
    } else if (c.style === "dotted") {
      // dotted
      noStroke();
      let dx = b.cx - a.cx;
      let dy = b.cy - a.cy;
      let len = sqrt(dx * dx + dy * dy);
      let spacing = 12;
      let n = max(2, floor(len / spacing));

      for (let i = 0; i < n; i++) {
        let t = i / (n - 1);
        let bx = a.cx + dx * t;
        let by = a.cy + dy * t;

        let n1 = noise(i * 0.2 + 300 + c.i);
        let n2 = noise(i * 0.2 + 500 + c.j);
        let jitterAmp = 2.5;
        let px = bx + (n1 - 0.5) * 2 * jitterAmp;
        let py = by + (n2 - 0.5) * 2 * jitterAmp;

        let r = 1.5;
        fill(c.hue, baseSat * 0.75, 85, baseAlpha + 20 * abs(strength - 1));
        circle(px, py, r * 2);
      }
      noStroke();
    } else if (c.style === "wavy") {
      // wavy line: sinusoidal offset along the connection
      let ax = a.cx;
      let ay = a.cy;
      let bx = b.cx;
      let by = b.cy;
      let dx = bx - ax;
      let dy = by - ay;
      let len = sqrt(dx * dx + dy * dy) || 0.0001;

      let ux = dx / len;
      let uy = dy / len;
      // perpendicular
      let px = -uy;
      let py = ux;

      let ampBase = 4; // base amplitude
      let amp = (ampBase + 4 * abs(strength - 1)) * vis; // more stretched => more wiggle

      let steps = 20;
      stroke(c.hue, baseSat * 0.7, 85, baseAlpha + 18 * abs(strength - 1));
      strokeWeight(0.9);
      noFill();

      beginShape();
      for (let i = 0; i <= steps; i++) {
        let t = i / steps;
        let bx0 = lerp(ax, bx, t);
        let by0 = lerp(ay, by, t);

        // animated wave along the perpendicular
        let phase = c.phase + frameCount * 0.03;
        let offset = sin(TWO_PI * t * 1.5 + phase) * amp;

        let wx = bx0 + px * offset;
        let wy = by0 + py * offset;

        vertex(wx, wy);
      }
      endShape();

      noStroke();
    }
  }
  noStroke();
}

// ------------------------------------------------------------
// INTERACTION: CLICK / TAP TO SPAWN NEW CLUSTERS
// ------------------------------------------------------------

function addFlakeAtPosition(screenX, screenY) {
  // Convert from screen coords to centered coords
  let cx = screenX - width / 2;
  let cy = screenY - height / 2;

  // Slight randomness around the click for organic feel
  cx += random(-20, 20);
  cy += random(-20, 20);

  let scaleFactor = random(0.6, 1.0);
  let baseHue = random(baseHues);

  let flake = createSnowflakeObject(cx, cy, scaleFactor, baseHue);
  flake.fromSetup = false;   // user-created
  flake.active = true;       // show immediately
  flake.visibility = 0;      // but fade in

  initFlakeSegments(flake);
  snowflakes.push(flake);

  // Rebuild connection graph so new flake is wired into the network
  createConnections();
}

function mousePressed() {
  addFlakeAtPosition(mouseX, mouseY);
}

function touchStarted() {
  addFlakeAtPosition(mouseX, mouseY);
  return false; // prevent default scrolling on mobile
}
