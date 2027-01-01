import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const tau = Math.PI * 2
const { sin, cos } = Math
const vec = (x, y, z) => new T.Vector3(x, y, z)
const up = vec(0, 1, 0)
const seaLevel = -0.58

// Bake local transforms and linear vertex colours once per independently moving part.
function batch() {
  const parts = []
  const positions = [], colors = []
  function add(geo, color, x, y, z, rotation) {
    geo.deleteAttribute('uv')
    if (geo.index) geo = geo.toNonIndexed()
    if (rotation) geo.applyQuaternion(rotation)
    geo.translate(x, y, z)
    const rgb = new T.Color(color)
    const attr = new T.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3)
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, rgb.r, rgb.g, rgb.b)
    geo.setAttribute('color', attr)
    parts.push(geo)
  }
  function tri(a, b, c, ca, cb = ca, cc = ca) {
    const rgb = new T.Color()
    for (const [point, color] of [[a, ca], [b, cb], [c, cc]]) {
      positions.push(...point)
      rgb.set(color).toArray(colors, colors.length)
    }
  }
  function quad(a, b, c, d, color) {
    tri(a, b, c, color)
    tri(a, c, d, color)
  }
  function box(x, y, z, w, h, d, color, yaw = 0) {
    add(new T.BoxGeometry(w, h, d), color, x, y, z, new T.Quaternion().setFromAxisAngle(up, yaw))
  }
  function ball(x, y, z, rx, ry, rz, color, detail = 0) {
    add(new T.IcosahedronGeometry(1, detail).scale(rx, ry, rz), color, x, y, z)
  }
  function rod(a, b, r, color, top = r, sides = 8) {
    const dir = vec(...b).sub(vec(...a))
    const mid = vec(...a).addScaledVector(dir, 0.5)
    add(new T.CylinderGeometry(top, r, dir.length(), sides), color, ...mid,
      new T.Quaternion().setFromUnitVectors(up, dir.normalize()))
  }
  function mesh(parent, material, name) {
    if (positions.length) {
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      geo.computeVertexNormals()
      parts.push(geo)
    }
    const result = new T.Mesh(mergeGeometries(parts), material)
    result.name = name
    parent.add(result)
    return result
  }
  return { add, tri, quad, box, ball, rod, mesh }
}

function shore(a, radius, y) {
  const r = radius * (1 + .034 * sin(3*a + .5) + .022 * cos(5*a) + .013 * sin(9*a + .8))
  return [7 * r * cos(a), y, 5.3 * r * sin(a)]
}

function terrain(land, sea, random) {
  // Shared contours keep the turf, sloping sand, shallows and foam aligned.
  const n = 80
  let prev
  function ring(target, r, y, color, variation = 0) {
    const row = Array.from({ length: n }, (_, i) => {
      const a = i * tau / n
      return {
        p: shore(a, r, y),
        c: new T.Color(color).multiplyScalar(1 + variation * (random() - .5))
      }
    })
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = row[i], b = row[j]
      if (!prev) target.tri([0, y, 0], b.p, a.p, color, b.c, a.c)
      else {
        const u = prev[i], v = prev[j]
        target.tri(u.p, v.p, b.p, u.c, v.c, b.c)
        target.tri(u.p, b.p, a.p, u.c, b.c, a.c)
      }
    }
    prev = row
  }
  ring(land, .62, 0, 0x7fc848)
  ring(land, .78, 0, 0xa6df58, .15)
  ring(land, .836, 0, 0xb7eb66, .16)
  ring(land, .852, -.048, 0x88cc42)
  ring(land, .857, -.15, 0x54ac49)
  ring(land, .855, -.196, 0x579842)
  ring(land, .865, -.201, 0xcfa352)
  ring(land, .889, -.216, 0xffd681)
  ring(land, .956, -.34, 0xffe5a6, .09)
  ring(land, .982, -.458, 0xffdb91)
  ring(land, 1.01, -.623, 0xe9b877)
  prev = null
  ring(sea, .99, seaLevel, 0xc0ffea)
  ring(sea, 1.05, seaLevel, 0x86f6df, .1)
  ring(sea, 1.19, seaLevel, 0x41e1dc, .13)
  ring(sea, 1.55, seaLevel, 0x21c4dc, .13)
  ring(sea, 2.25, seaLevel, 0x219fd9, .09)
  ring(sea, 3.6, seaLevel, 0x378ed0)
  ring(sea, 20, seaLevel, 0x378ed0)
}

export function island(scene) {
  let seed = 7224
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const root = new T.Group()
  root.name = 'Island'
  root.scale.set(1.68, 1.52, 1.68)
  scene.add(root)
  const clay = new T.MeshStandardMaterial({ vertexColors: true, roughness: .91, flatShading: true, side: T.DoubleSide })
  const water = lagoonMaterial()
  const land = batch(), sea = batch()
  terrain(land, sea, random)
  garden(land, random)
  const tide = breakers(root, random)
  const drift = sky(root, clay)
  const lit = batch()
  const lights = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  const sail = harbour(land, lit, root, clay, random)
  // Contact shadows and ripples share the water batch, including under the pier.
  function ripple(x, z, w, d) {
    const edge = (a,r) => [x + w*r*cos(a), seaLevel+.006, z + d*r*sin(a) - w*r*cos(a)*.19]
    for (let i = 0; i < 24; i++) {
      const a = i*tau/24, b = (i+1)*tau/24
      sea.tri(edge(a,0),edge(b,1),edge(a,1),0x087c9a,0x36c9c8,0x36c9c8)
      if (i%6 < 4) sea.quad(edge(a,1),edge(b,1),edge(b,1.065),edge(a,1.065),0xcbfff5)
    }
  }
  ripple(-1.48,6.22,.97,.418)
  ripple(-3.82,5.89,.22,.148)
  ripple(-2.9,5.89,.22,.148)
  lit.mesh(root, lights, 'Pier lamps')
  sea.mesh(root, water, 'Lagoon')
  const shoreMesh = land.mesh(root, clay, 'Shore')
  shoreMesh.receiveShadow = shoreMesh.castShadow = true
  const events = [lanterns(root, clay, lights), pine(root, clay, lights), fireworks(root, random)]
  const animate = (timeSeconds, nightBoolean, festivalString) => {
    for (const event of events) event(timeSeconds, festivalString)
    sail(timeSeconds)
    tide(timeSeconds, nightBoolean)
    drift(timeSeconds, festivalString)
    clay.color.setScalar(nightBoolean ? 1.32 : 1)
    const { tint, horizon } = water.uniforms
    tint.value.set(nightBoolean ? 0x47679d : 0xffffff)
    horizon.value.set(scene.background?.isColor ? scene.background : (nightBoolean ? 0x233e6e : 0x93ddf9))
  }
  animate(0, false, '')
  return animate
}

function garden(land, random) {
  const leaves = [0x209e64, 0x24b767, 0x72cf3d, 0xa4dd36, 0x45bd51]
  const stone = [0x8b9da2, 0xb9bbb1, 0xe7d6b9]
  function shade(x, z, w, d) {
    const y = .001 + random() * .003
    for (let i = 0; i < 12; i++) {
      const edge = a => [x + w*cos(a), y, z + d*sin(a)]
      land.tri([x, y, z], edge((i+1)*tau/12), edge(i*tau/12), 0x438f42, 0xa6db54, 0xa6db54)
    }
  }

  function palm(x, z, height, lean) {
    shade(x, z, .53, .4)
    const trunk = t => [x + lean*t*t, height*t, z + .13*sin(3*t)]
    for (let i = 0; i < 10; i++) {
      const r = (.085 - .003*i)*height
      land.rod(trunk(i/10), trunk((i+1)/10), r, i%2 ? 0xbb7240 : 0xd3894a, r*.79)
    }
    // Each frond folds along a high spine and splits towards the tip.
    const [cx, cy, cz] = trunk(1)
    for (let i = 0; i < 11; i++) {
      const a = i*2.4 + x
      const len = height * ((i < 7 ? .51 : .34) + random()*.12)
      const lift = i < 7 ? -.31 + .32*random() : .21 + .35*random()
      const point = (t, side) => {
        const w = side * len * .2 * sin(Math.PI*t)**.65
        return [cx + len*t*cos(a) - w*sin(a),
          cy + len*(.29*sin(Math.PI*t) + lift*t) - Math.abs(w)*.45,
          cz + len*t*sin(a) + w*cos(a)]
      }
      const base = leaves[i < 7 ? i%3 : 2+i%3]
      for (const side of [-1, 1]) {
        const color = new T.Color(base).multiplyScalar(side > 0 ? 1 : .77)
        const stops = [[0,0],[.25,1],[.48,1],[.43,.36],[.53,1],[.74,1],[.66,.42],[.79,1],[1,0]]
        for (let j = 1; j < stops.length; j++) {
          const [u, p] = stops[j-1], [v, q] = stops[j]
          const a0 = point(u, side*p), b0 = point(v, side*q)
          const a1 = point((j-1)/8, 0), b1 = point(j/8, 0)
          if (j > 1) land.tri(a1, a0, b1, color)
          if (j < 8) land.tri(b1, a0, b0, color)
        }
      }
    }
    for (let i = 0; i < 3; i++) {
      land.ball(cx+.15*cos(i*2), cy-.1-.065*i, cz+.15*sin(i*2), .125,.15,.125, i ? 0xb2612e : 0xf5ad29, 1)
    }
  }
  palm(-5.14, .68, 2.24, -.48)
  palm(-4.45, 2.04, 1.52, -.34)
  palm(5.49, -.78, 2.44, .67)
  palm(4.68, -2.12, 1.68, .22)
  palm(-2.91, -3.23, 1.62, -.47)

  function flowers(x, z, size, count) {
    shade(x, z, size*.94, size*.57)
    for (let i = 0; i < count; i++) {
      const xx = x + (random()-.5)*size*1.6, zz = z + (random()-.5)*size*.82
      const h = .11 + random()*.17
      for (let j = 0; j < 4; j++) {
        const a = j*1.57 + i
        land.rod([xx,0,zz], [xx+.13*cos(a),h*(.4+random()*.6),zz+.13*sin(a)],
          .057, leaves[(i+j)%5], .003, 4)
      }
      if (i%3 === 1) continue
      const color = [0xff5d61,0xfff2ce,0xffba12,0xff719a,0xfffbf5][i%5]
      land.rod([xx,0,zz], [xx,h,zz], .016, 0x338345, .013, 5)
      for (let j = 0; j < 5; j++) {
        const a = j*tau/5
        land.ball(xx+.062*cos(a),h+.044*sin(a),zz-.044*sin(a), .05,.048,.046, color)
      }
      land.ball(xx,h+.02,zz+.022, .045,.047,.045, 0xffad13)
    }
  }
  for (const [x,z,r] of [[-5,.1,.49],[-4.76,1.52,.33],[5.47,.63,.31],[4.98,-1.44,.41],
    [-2.56,-3.03,.31],[3.44,-2.7,.35],[-4.6,-1.56,.57],[2.55,3.44,.25]]) {
    shade(x,z,r*1.32,r)
    land.ball(x,r*.55,z,r,r*.94,r*.87,0x40b765,1)
    land.ball(x-r*.74,r*.3,z+.12,r*.68,r*.69,r*.66,0x87cc3f,1)
    land.ball(x+r*.68,r*.36,z+.08,r*.66,r*.75,r*.7,0x62c743,1)
  }
  flowers(-4.24,2.42,.46,6)
  flowers(-5.22,1.14,.45,6)
  flowers(5.14,1.12,.47,8)
  flowers(3.92,2.59,.57,9)
  flowers(2.34,3.62,.53,7)
  flowers(-1.82,3.88,.44,6)
  flowers(-3.46,-2.85,.54,6)
  flowers(3.82,-2.68,.56,7)

  // Low, irregular pavers from the landing to the entrance.
  for (let i = 0; i < 8; i++) {
    const f = i/7, x = -2.96 + f*2.95, z = 3.24 - f*.97 + .16*sin(f*4)
    const tile = new T.CylinderGeometry(.22,.24,.042,7).scale(.88,1,1.24)
    land.add(tile, i%3 ? 0xffebbd : 0xfff6da, x,.002,z, new T.Quaternion().setFromAxisAngle(up, .23+random()*.52))
  }
  for (let i = 0; i < 31; i++) {
    const a = i*2.4, [x,y,z] = shore(a, .904 + random()*.042, -.265)
    const s = i%7 ? .045 + random()*.067 : .19
    land.ball(x,y,z,s*1.36,s*.91,s,stone[i%3])
    if (s > .13) land.ball(x+.2,y,z+.07,.135,.105,.12,stone[(i+1)%3])
  }
  for (const a of [.5,1.25,1.83,2.67,4.5]) {
    const [x,y,z] = shore(a,.923,-.256)
    for (let i = 0; i < 5; i++) {
      const dx = .145*cos(i*tau/5+a), dz = .145*sin(i*tau/5+a)
      land.rod([x,y,z],[x+dx,y-.3*(dx*cos(a)+dz*sin(a)),z+dz],.057,0xff7143,.014,5)
    }
  }
}

function harbour(land, lit, root, clay, random) {
  const wood = 0x9e5738, cream = 0xfff3d2, red = 0xff4936
  const pierX = -3.36
  for (let i = 0; i < 13; i++) {
    land.box(pierX, -.046, 3.31 + i*.215, 1.16 + random()*.037, .112, .202,
      [0xe49754,0xf5b462,0xeea362,0xe6a361][i%4], (random()-.5)*.029)
  }
  for (const side of [-1,1]) {
    const x = pierX + side*.46
    land.box(x,-.152,4.6,.105,.144,2.81,wood)
    for (let i = 0; i < 3; i++) {
      const z = 3.53 + 1.18*i
      land.rod([x,-.72,z],[x,.28,z],.088,wood,.077)
      land.rod([x,.155,z],[x,.224,z],.086,cream)
      land.rod([x,.28,z],[x,.303,z],.079,0xffc578)
      if (i !== 1) {
        lit.ball(x,.368,z,.076,.107,.076,0xffca65,1)
        land.rod([x,.44,z],[x,.505,z],.103,0x276478,.03)
      }
      if (side === -1 && i < 2) {
        const rope = t => [x,.2-.15*sin(t*Math.PI),z+1.18*t]
        for (let j = 0; j < 7; j++) land.rod(rope(j/7),rope((j+1)/7),.019,cream,.019,5)
      }
    }
  }
  for (let i = 0; i < 8; i++) {
    const arc = new T.TorusGeometry(.175,.053,7,4,tau/8).rotateZ(i*tau/8).rotateX(-Math.PI/2)
    land.add(arc, i%2 ? red : cream, pierX-.21,.069,5.24)
  }

  const boat = batch()
  // Tapered keel with a painted gunwale, inset cockpit and wooden seats.
  const stations = [[-.85,.25,.34],[-.52,.39,.31],[.17,.41,.31],[.61,.29,.35],[.99,0,.46]]
  for (let i = 1; i < stations.length; i++) {
    const [x,w,h] = stations[i-1], [u,v,k] = stations[i]
    for (const side of [-1,1]) {
      const p = (xx,ww,hh,t) => [xx*(.86+.14*t), -.07+(hh+.07)*t, side*ww*(.55+.45*t)]
      for (const [a,b,color] of [[0,.52,0x155b80],[.52,.84,0x19a7ba],[.84,1,cream]]) {
        boat.quad(p(x,w,h,a),p(u,v,k,a),p(u,v,k,b),p(x,w,h,b),color)
      }
      boat.rod([x,h,w*side],[u,k,v*side],.03,0xbc6431)
    }
    boat.quad([x,h-.046,-w],[u,k-.046,-v],[u,k-.046,v],[x,h-.046,w],0x924132)
  }
  boat.quad([-.85,.34,-.25],[-.85,.34,.25],[-.73,-.07,.14],[-.73,-.07,-.14],0x168493)
  for (const x of [-.53,.26]) boat.box(x,.304,0,.14,.039,.73,0xf5b155)
  boat.rod([.04,.25,0],[.04,1.85,0],.027,wood,.018)
  boat.rod([-.81,.518,0],[.07,.518,0],.021,wood)
  const sail = (t, side) => [.002 - side*.78*(1-t), .56 + t*1.14, .085*sin(t*Math.PI)]
  for (let i = 0; i < 5; i++) {
    const a = i/5, b = (i+1)/5
    boat.quad(sail(a,0),sail(a,1),sail(b,1),sail(b,0), i%2 ? red : 0xfff8e7)
  }
  boat.tri([.12,.56,0],[.78,.56,0],[.12,1.58,0],0xffcf45)
  boat.tri([.03,1.88,0],[.03,1.7,0],[-.34,1.8,.036],red)
  const ship = boat.mesh(root, clay, 'Sloop')
  return t => {
    ship.position.set(-1.48 + .047*sin(t*.8),seaLevel+.03*sin(2*t),6.22 + .054*cos(t*.83))
    ship.rotation.set(.045*sin(t*1.74), .22+.04*cos(t*.72), .033*cos(t*1.35))
  }
}

function breakers(root, random) {
  const foam = batch(), waves = []
  const y = seaLevel + .012
  // Broken wavefronts. A single position buffer carries both surf and reflections.
  let cursor = 0
  for (let row = 0; row < 2; row++) {
    const count = row ? 24 : 18
    for (let i = 0; i < count; i++) {
      const start = i*tau/count, span = tau/count*(row ? .18+random()*.53 : .81+random()*.19)
      const radius = row ? 1.066 + random()*.055 : 1.008
      const color = row ? 0xc3fff6 : 0xf5fffb
      const edge = (t, outer) => {
        const r = radius + sin(t*7+i)*.004 + outer*(.004+.016*sin(t*Math.PI))*(row ? .53 : 1)
        return shore(start+t*span,r,y)
      }
      for (let j = 0; j < 10; j++) {
        const t = j/10, u = (j+1)/10
        foam.quad(edge(t,0),edge(u,0),edge(u,1),edge(t,1),color)
      }
      waves.push({ start:cursor, end:cursor+60, phase:start*4+row*3, row })
      cursor += 60
    }
  }
  for (let i = 0; i < 380; i++) {
    const a = random()*tau, r = 1.03 + random()**1.6*1.85
    const [x,,z] = shore(a,r,y)
    const w = .05 + random()**2*.43, d = .018 + w*.085
    const color = i%5 ? 0x8ceef1 : 0xf9fffc
    foam.quad([x-w,y,z+w*.32],[x,y,z+d],[x+w,y,z-w*.32],[x,y,z-d],color)
    if (i%9 === 0) {
      foam.quad([x-.027,y+.052,z],[x,y+.123,z],[x+.027,y+.052,z],[x,y,z],0xffffff)
    }
    const end = cursor + (i%9 ? 6 : 12)
    waves.push({ start:cursor, end, phase:random()*tau, x, z })
    cursor = end
  }
  const material = new T.MeshBasicMaterial({ vertexColors:true, side:T.DoubleSide })
  const mesh = foam.mesh(root, material, 'Surf')
  const pos = mesh.geometry.attributes.position
  pos.setUsage(T.DynamicDrawUsage)
  const original = pos.array.slice()
  return (time, night) => {
    material.color.set(night ? 0x72bbda : 0xffffff)
    for (const wave of waves) {
      const v = sin(time*1.55+wave.phase)
      for (let j = wave.start; j < wave.end; j++) {
        const x = original[3*j], z = original[3*j+2]
        if (wave.row !== undefined) {
          const scale = 1 + (wave.row ? .018 : .006)*v
          pos.setX(j, x*scale)
          pos.setZ(j, z*scale)
        } else {
          pos.setX(j, x + (x-wave.x)*v*.49 + v*.073)
          pos.setZ(j, z + (z-wave.z)*v*.49 - v*.036)
        }
      }
    }
    pos.needsUpdate = true
  }
}

function sky(root, clay) {
  const clouds = batch()
  for (const [x,y,z,s] of [[-10,3.15,-9,.94],[4.4,2.48,-8,.75],[-10.5,5.6,-14,.62]]) {
    for (const [u,v,r] of [[-1,.02,.47],[-.4,.2,.75],[.3,.35,.98],[1.03,.06,.53],[0,-.1,.86]]) {
      clouds.ball(x+s*u,y+s*v,z-.32*s*u,r*s,.63*r*s,r*s*.7,0xfaffff,1)
    }
  }
  const mist = clouds.mesh(root,clay,'Clouds')
  return (t, festival) => {
    mist.position.x = .68*sin(t*.095)
    mist.visible = festival !== 'newyear'
  }
}

// On a tall phone the orthographic frustum extends below the camera's footprint.
// Keep the water alone inside the depth range there, then blend to the actual sky.
function lagoonMaterial() {
  return new T.ShaderMaterial({
    vertexColors: true,
    uniforms: {
      tint: { value: new T.Color() },
      horizon: { value: new T.Color(0x93ddf9) }
    },
    vertexShader: `
      varying vec3 seaColor;
      varying vec2 offset;
      varying float depth;
      void main() {
        seaColor = color;
        offset = position.xz;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        depth = -view.z;
        gl_Position = projectionMatrix * view;
        if (projectionMatrix[3][3] == 1.0) {
          gl_Position.z = clamp(gl_Position.z, -0.9999, 0.9999);
        }
      }
    `,
    fragmentShader: `
      uniform vec3 horizon;
      uniform vec3 tint;
      varying vec3 seaColor;
      varying vec2 offset;
      varying float depth;
      void main() {
        float distanceToSky = mix(30.0, 26.0, smoothstep(12.0, 30.0, depth));
        float fade = smoothstep(10.0, distanceToSky, length(offset));
        gl_FragColor = vec4(mix(seaColor * tint, horizon, fade), 1.0);
        #include <colorspace_fragment>
      }
    `
  })
}

function lanterns(root, clay, lights) {
  const group = new T.Group()
  const poles = batch(), lamps = batch()
  const gold = 0xffbf32, red = 0xff3523
  for (const [x,z,sign] of [[-4.03,2.76,-1],[5.49,1.18,1]]) {
    poles.rod([x,0,z],[x,1.86,z],.051,0xac3222)
    poles.rod([x,0,z],[x,.22,z],.12,0xb44624,.085)
    poles.rod([x,.205,z],[x,.248,z],.09,gold)
    poles.rod([x-.17*sign,1.74,z],[x+.96*sign,1.74,z],.042,0x8a3023)
    poles.rod([x,1.43,z],[x+.29*sign,1.73,z],.026,gold)
    lamps.ball(x,0,z,.088,.088,.088,gold,1)
    for (let i = 0; i < 2; i++) {
      const xx = x + sign*(.34+i*.48), y = -.55 + .16*i
      lamps.rod([xx,-.12,z],[xx,y,z],.012,0x6d291e)
      lamps.ball(xx,y,z,.227,.244,.227,red,1)
      for (const s of [-1,1]) {
        lamps.rod([xx,y+s*.192,z],[xx,y+s*.248,z],.119,gold)
        lamps.rod([xx,y+s*.144,z],[xx,y+s*.161,z],.186,0xff8d21)
      }
      lamps.rod([xx,y-.25,z],[xx,y-.44,z],.021,gold,.039)
      lamps.ball(xx,y,z+.215,.048,.081,.016,0xffdb54)
    }
  }
  poles.mesh(group,clay,'Festival posts')
  const pendants = lamps.mesh(group,lights,'Spring lanterns')
  pendants.position.y = 1.86
  root.add(group)
  return (t, festival) => {
    group.visible = festival === 'spring'
    pendants.position.x = .022*sin(t*1.95)
  }
}

function pine(root, clay, lights) {
  const tree = batch(), ornaments = batch()
  const group = new T.Group()
  group.position.set(-4.53,0,2.32)
  tree.rod([0,0,0],[0,.58,0],.14,0x8e4026)
  for (let i = 0; i < 4; i++) {
    const r = .71-.115*i, y = .32+.39*i
    tree.rod([0,y,0],[0,y+.78,0],r,[0x076446,0x0b8655,0x19a265,0x38b268][i],.012,10)
    tree.rod([0,y+.57,0],[0,y+.8,0],r*.32,0xedfffc,.008,10)
    for (let j = 0; j < 12; j++) {
      const a = j*tau/12+i, h = .115+.057*cos(3*a)
      const s = j%2 ? .048 : .067, d = r*(1-h/.78)
      ornaments.ball(d*cos(a),y+h,d*sin(a),s,s,s,[0xff3523,0xfff5b4,0xffbd19,0x63eaff][j%4])
    }
  }
  const point = j => {
    const r = j%2 ? .107 : .235, a = j*tau/10
    return [sin(a)*r,2.27+cos(a)*r,-.35*sin(a)*r]
  }
  for (let i = 0; i < 10; i++) ornaments.tri([.035,2.27,.1],point(i+1),point(i),i%2 ? 0xffb72f : 0xfff58a)
  for (const [x,z,h,color] of [[-.32,.42,.29,0xeb4337],[.25,.37,.35,0x1f9ddd],[.46,.5,.2,0xff7338]]) {
    tree.box(x,h/2,z,h,h,h,color)
    tree.box(x,h/2,z,h+.01,h+.01,.056,0xffd05c)
    tree.box(x,h/2,z,.056,h+.012,h+.01,0xffd05c)
  }
  tree.mesh(group,clay,'Christmas pine')
  const decor = ornaments.mesh(group,lights,'Baubles and star')
  root.add(group)
  return (t, festival) => {
    group.visible = festival === 'christmas'
    decor.scale.setScalar(1+.005*sin(3*t))
  }
}

// A single dynamic mesh for all rockets, trailing sparks and falling embers.
function fireworks(root, random) {
  const bursts = [[-7.84,3.22,-4.25,0xff7166],[4.69,4.28,-5.5,0xffcc36],
    [-8.22,4.84,-5.13,0x45f8fa],[4.03,3.16,-6.65,0xff74ce]]
  const sparks = [], colors = [], indices = []
  for (const [x,y,z,color] of bursts) {
    for (let i = 0; i < 38; i++) {
      const a = i*2.4, f = random()*2-1, r = Math.sqrt(1-f*f), speed = 1+random()*.55
      const c = new T.Color(i%5 ? color : 0xfffada)
      sparks.push({ x,y,z, dx:speed*r*cos(a), dy:speed*r*sin(a), dz:speed*f })
      for (let j = 0; j < 5; j++) {
        const k = colors.length/3
        for (let v = 0; v < 4; v++) colors.push(c.r,c.g,c.b)
        indices.push(k,k+1,k+2,k,k+2,k+3)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(colors.length),3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  const mesh = new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh.frustumCulled = false
  mesh.name = 'New Year fireworks'
  root.add(mesh)
  return (time, festival) => {
    mesh.visible = festival === 'newyear'
    if (!mesh.visible) return
    let k = 0
    for (let i = 0; i < sparks.length; i++) {
      const p = sparks[i], age = (time + Math.floor(i/38)*1.03)%4.12
      if (age > 2.14 || (age < .57 && i%38 !== 0)) continue
      for (let j = 0; j < 5; j++) {
        const t = age-.57-j*.039
        if (t < 0 && i%38 !== 0) continue
        const f = 1-Math.exp(-Math.max(0,t)*1.76)
        const x = p.x+p.dx*f, z = p.z+p.dz*f
        const y = p.y+p.dy*f+(t < 0 ? 5*t : -.79*t*t)
        const size = .057*(1-.181*j)*Math.min(1,(2.14-age)*1.56)
        pos.setXYZ(k++,x-size,y,z+.36*size)
        pos.setXYZ(k++,x,y+size*1.35,z)
        pos.setXYZ(k++,x+size,y,z-.36*size)
        pos.setXYZ(k++,x,y-size*1.35,z)
      }
    }
    geometry.setDrawRange(0,k/4*6)
    pos.needsUpdate = true
  }
}
