// Prepara os modelos do diorama da landing page a partir dos .glb do jogo (só leitura no jogo).
// Uso (da pasta website/tools):  npm install && npm run prepare
// Saída: website/assets/models/*.glb — recortes leves (só as animações e peças que a página usa).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize, resample } from '@gltf-transform/functions';
import { copyFileSync, mkdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..');            // raiz do projeto Godot
const OUT = join(here, '..', 'assets', 'models');
mkdirSync(OUT, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

// Elenco do diorama: as peças de roupa precisam bater com website/js/cast.json.
const cast = JSON.parse(readFileSync(join(here, '..', 'js', 'cast.json'), 'utf8'));
const KUBE_ANIMS = [...new Set(cast.awafolks.map((a) => a.anim).concat(['AF_Idle'], cast.reactions.awafolk))];
const CAT_ANIMS = [...new Set(cast.cats.map((c) => c.anim).concat(['idle'], cast.reactions.cat))];
const meta = JSON.parse(readFileSync(join(ROOT, 'assets/kube/kube_meta.json'), 'utf8'));
const PIECE_MESHES = new Set(cast.awafolks.flatMap((a) => a.pieces).map((p) => {
  if (!meta.pieces[p]) throw new Error(`peça desconhecida: ${p}`);
  return meta.pieces[p].mesh;
}));

// Shape keys (físicos, encaixes de chapéu) não são usados no diorama e pesam a maior parte do arquivo.
function dropMorphs(doc) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) for (const t of prim.listTargets()) prim.removeTarget(t);
    mesh.setWeights([]);
  }
}

// O GLTFLoader nomeia os objetos pelo nó; a página procura peças e partes do corpo pelo nome da malha.
function nameNodesByMesh(doc) {
  for (const node of doc.getRoot().listNodes()) if (node.getMesh()) node.setName(node.getMesh().getName());
}

function size(p) { return (statSync(p).size / 1024).toFixed(0) + ' KB'; }

async function keepAnimations(src, dst, keep) {
  const doc = await io.read(src);
  for (const a of doc.getRoot().listAnimations()) if (!keep.includes(a.getName())) a.dispose();
  const missing = keep.filter((n) => !doc.getRoot().listAnimations().some((a) => a.getName() === n));
  if (missing.length) throw new Error(`${src}: animações ausentes ${missing}`);
  dropMorphs(doc);
  nameNodesByMesh(doc);
  await doc.transform(resample(), prune(), dedup(), quantize());
  await io.write(dst, doc);
  console.log('ok', dst, size(dst));
}

async function keepPieces(src, dst) {
  const doc = await io.read(src);
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (mesh && !PIECE_MESHES.has(mesh.getName())) node.setMesh(null);
  }
  dropMorphs(doc);
  nameNodesByMesh(doc);
  await doc.transform(prune({ keepLeaves: true }), dedup(), quantize());
  await io.write(dst, doc);
  console.log('ok', dst, size(dst));
}

// Recorte do kube_meta.json que a página usa: malha e grupos do corpo que cada peça esconde.
const pieces = Object.fromEntries(cast.awafolks.flatMap((a) => a.pieces)
  .map((p) => [p, { mesh: meta.pieces[p].mesh, hides_groups: meta.pieces[p].hides_groups }]));
writeFileSync(join(OUT, 'pieces.json'), JSON.stringify(pieces, null, 1));

await keepAnimations(join(ROOT, 'assets/kube/kube_base.glb'), join(OUT, 'kube.glb'), KUBE_ANIMS);
await keepPieces(join(ROOT, 'assets/kube/kube_wardrobe.glb'), join(OUT, 'kube_roupas.glb'));
await keepAnimations(join(ROOT, 'assets/kube_cat/kube_cat.glb'), join(OUT, 'kube_cat.glb'), CAT_ANIMS);

// Objetos do catálogo: já são leves; copiados como estão.
for (const id of cast.objects) {
  const dst = join(OUT, `${id}.glb`);
  copyFileSync(join(ROOT, 'assets/objects', `${id}.glb`), dst);
  console.log('ok', dst, size(dst));
}
