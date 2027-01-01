/** 海岸線（Natural Earth 1:110m、パブリックドメイン。world-atlas 2.0.2）を、描画に必要な座標だけにする。 */
import { readFileSync, writeFileSync } from 'node:fs'
import { feature } from 'topojson-client'
const w = JSON.parse(readFileSync('node_modules/world-atlas/land-110m.json', 'utf8')), f = feature(w, w.objects.land)
const polygons = (f.features ?? [f]).flatMap((x) => (x.geometry.type === 'Polygon' ? [x.geometry.coordinates] : x.geometry.coordinates))
const r = (n) => Math.round(n * 10) / 10
writeFileSync('src/data/land.json', JSON.stringify(polygons.map((p) => p.map((ring) => ring.flatMap(([lon, lat]) => [r(lon), r(lat)])))))
console.log(polygons.length)
