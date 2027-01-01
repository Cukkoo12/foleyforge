// Written by scripts/importTextures.ts. Run it again instead of editing this file.
import { type TextureInfo } from './textures.ts';

export const TEXTURES: readonly TextureInfo[] = [
  { id: 'chain-rattle', description: 'heavy iron chain moving and rattling', material: 'metal', seconds: 2.1 },
  { id: 'metal-bars-fall', description: 'two thin steel bars clattering on the ground', material: 'metal', seconds: 1.45 },
  { id: 'iron-bar-drop', description: 'solid iron bar dropped on the ground, short ring', material: 'metal', seconds: 1.05 },
  { id: 'gate-squeak', description: 'rusty metal gate hinge squeaking', material: 'metal', seconds: 1.1 },
  { id: 'gate-slam', description: 'large metal barrier slamming shut', material: 'metal', seconds: 1.6 },
  { id: 'glass-shatter', description: 'drinking glass exploding on a hard floor', material: 'glass', seconds: 1.8 },
  { id: 'glass-debris', description: 'a handful of glass shards dropping', material: 'glass', seconds: 0.95 },
  { id: 'twig-snap', description: 'one dry twig snapping; slow it down for breaking planks and bones', material: 'wood', seconds: 0.2 },
  { id: 'floor-creak', description: 'old oak floorboard creaking', material: 'wood', seconds: 0.65 },
  { id: 'wood-knock', description: 'single hard knock of a wooden gavel', material: 'wood', seconds: 0.3 },
  { id: 'rocks-fall', description: 'heavy stones tumbling onto a pile', material: 'stone', seconds: 3.05 },
  { id: 'stone-slide', description: 'heavy stone slab dragged over stone', material: 'stone', seconds: 2.8 },
  { id: 'gravel-step', description: 'one heavy footstep crunching on gravel', material: 'stone', seconds: 0.52 },
  { id: 'splash-big', description: 'big stone plunging into deep water', material: 'hollow', seconds: 2.36 },
  { id: 'splash-small', description: 'small stone plopping into a pond', material: 'hollow', seconds: 1.94 },
  { id: 'fire-ignite', description: 'fuel igniting with a soft whoomp, then crackling flames', material: 'hollow', seconds: 1.65 },
  { id: 'cloth-rub', description: 'synthetic coat fabric rubbing and rustling', material: 'stone', seconds: 1.2 },
  { id: 'cloth-rip', description: 'cloth being torn', material: 'stone', seconds: 1.3 },
  { id: 'wind-howl', description: 'wind howling through a chimney', material: 'hollow', seconds: 3 },
  { id: 'rope-swing', description: 'long rope swung through the air', material: 'hollow', seconds: 0.48 },
];
