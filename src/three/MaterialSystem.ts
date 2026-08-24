/**
 * Applies each crop's material profile to a freshly-loaded GLB.
 *
 * The source models arrive as MeshStandardMaterial with baked basecolour,
 * normal and roughness-metalness maps. This system swaps in a
 * MeshPhysicalNodeMaterial that keeps those maps but drives roughness, sheen,
 * specular, emissive and colour through the TSL nodes in tsl/seedShading.ts —
 * so a bean reads glossy and dense while a sunflower hull reads dry and matte.
 */
import * as THREE from 'three/webgpu';
import type { MaterialProfile, Seed, ViewId } from '@/data/types';
import type { QualitySettings } from './quality';
import {
  buildColorNode, buildEmissiveNode, buildRoughnessNode, buildSheenNode,
  buildSheenRoughnessNode, createShadingUniforms, type SeedShadingUniforms,
} from './tsl/seedShading';

export interface PreparedModel {
  root: THREE.Object3D;
  meshes: THREE.Mesh[];
  materials: THREE.MeshPhysicalNodeMaterial[];
  uniforms: SeedShadingUniforms;
  /** Textures this model owns, tracked so ResourceManager can free them. */
  textures: THREE.Texture[];
  /**
   * Fraction of the mesh each segmented tissue covers, or null if this model
   * carries no `_TISSUE` attribute. Used to decide whether a structure's label
   * is specific enough to highlight by, or whether it covers so much of the
   * mesh that the spatial falloff is more honest.
   */
  tissueFractions: number[] | null;
}

const TISSUE_TINT: Record<string, string> = {
  coat: '#8a6a34',
  storage: '#3f8a5c',
  transfer: '#2f7a49',
  embryo: '#4e9a68',
  surface: '#6f8a4a',
  growth: '#3f8a5c',
};

export function highlightTint(tissue: string): THREE.Color {
  return new THREE.Color(TISSUE_TINT[tissue] ?? '#3f8a5c');
}

const lerp = THREE.MathUtils.lerp;

/** How much of the mesh each tissue label covers. */
function measureTissues(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const counts: number[] = [];
  for (let i = 0; i < attribute.count; i++) {
    const id = Math.round(attribute.getX(i));
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return Array.from({ length: counts.length }, (_, i) => (counts[i] ?? 0) / attribute.count);
}

/**
 * Adapts a crop's material profile to the model state on stage.
 *
 * A seed's profile describes its *intact exterior* — the polished testa of a
 * bean, the waxy pericarp of a maize kernel. A longitudinal section exposes
 * something else entirely: cut parenchyma is matte, barely specular, and thin
 * enough to transmit light. Applying the exterior profile to a section makes a
 * bean's cotyledons read as varnished wood.
 *
 * Rather than hand-tuning 24 separate profiles, the same physically-motivated
 * rule is applied to every crop, and `ModelView.material` remains available for
 * any specimen that needs an exception.
 */
export function profileForView(profile: MaterialProfile, view: ViewId): MaterialProfile {
  if (view === 'section') {
    return {
      ...profile,
      // Cut tissue is matte: pull both ends of the roughness range up.
      roughness: [lerp(profile.roughness[0], 0.58, 0.6), lerp(profile.roughness[1], 0.82, 0.55)],
      specular: profile.specular * 0.5,
      sheen: profile.sheen * 0.45,
      // Thin cut tissue transmits noticeably more light than an intact coat.
      translucency: Math.min(0.78, profile.translucency * 1.3),
      fresnel: profile.fresnel * 0.7,
      fuzz: profile.fuzz * 0.35,
    };
  }

  if (view === 'germinating') {
    return {
      ...profile,
      // Imbibed tissue is wet: glossier than dry storage, and more translucent.
      roughness: [Math.max(0.1, profile.roughness[0] * 0.82), profile.roughness[1] * 0.88],
      specular: Math.min(1, profile.specular * 1.15),
      translucency: Math.min(0.8, profile.translucency * 1.2),
      fuzz: profile.fuzz * 0.7,
    };
  }

  return profile;
}

/**
 * 1×1 stand-ins so the node graph never has to branch on a missing map. Most
 * models ship all three PBR maps, but `maize-whole` carries basecolour only —
 * without fallbacks that single exception would fork every shader.
 */
function fallbackTexture(r: number, g: number, b: number) {
  const data = new Uint8Array([r, g, b, 255]);
  const texture = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  texture.needsUpdate = true;
  return texture;
}

export class MaterialSystem {
  /** Mid-roughness, non-metal. Channel layout matches glTF: G = roughness. */
  private fallbackRM = fallbackTexture(0, 128, 0);
  /** Flat tangent-space normal. */
  private fallbackNormal = fallbackTexture(128, 128, 255);
  /** Neutral warm albedo, used only if a model somehow arrives untextured. */
  private fallbackBase = fallbackTexture(184, 168, 140);

  constructor(private quality: QualitySettings) {
    this.fallbackBase.colorSpace = THREE.SRGBColorSpace;
  }

  setQuality(quality: QualitySettings) {
    this.quality = quality;
  }

  /**
   * Rebuilds every material on `root` from the seed's profile. Returns the
   * meshes, the new materials and the shared uniform block that the annotation
   * system animates.
   */
  prepare(root: THREE.Object3D, seed: Seed, view: ViewId, override?: Partial<MaterialProfile>): PreparedModel {
    const profile = { ...profileForView(seed.material, view), ...override };
    const uniforms = createShadingUniforms();
    const meshes: THREE.Mesh[] = [];
    const materials: THREE.MeshPhysicalNodeMaterial[] = [];
    const textures: THREE.Texture[] = [];
    let tissueFractions: number[] | null = null;

    root.traverse((object) => {
      if (!(object as THREE.Mesh).isMesh) return;
      const mesh = object as THREE.Mesh;
      const source = mesh.material as THREE.MeshStandardMaterial;

      const baseMap = source.map ?? this.fallbackBase;
      const normalMap = source.normalMap ?? this.fallbackNormal;
      const rmMap = source.roughnessMap ?? source.metalnessMap ?? this.fallbackRM;

      for (const map of [source.map, source.normalMap, source.roughnessMap, source.metalnessMap]) {
        if (!map) continue;
        // Only maps the model actually owns are tracked for disposal — the
        // shared fallbacks outlive every model.
        textures.push(map);
        map.anisotropy = this.quality.anisotropy;
        map.generateMipmaps = true;
      }
      if (source.map) source.map.colorSpace = THREE.SRGBColorSpace;

      const tissue = mesh.geometry.getAttribute('_tissue');
      if (tissue && !tissueFractions) tissueFractions = measureTissues(tissue);

      const material = this.buildMaterial(
        profile,
        { baseMap, normalMap, rmMap },
        uniforms,
        {
          syntheticRoughness: !source.roughnessMap && !source.metalnessMap,
          hasTissue: Boolean(tissue),
        },
      );

      mesh.material = material;
      mesh.castShadow = this.quality.shadows;
      mesh.receiveShadow = false;
      mesh.frustumCulled = true;

      meshes.push(mesh);
      materials.push(material);

      // The source material is replaced wholesale; release it now. Its
      // textures are retained above and freed by ResourceManager.
      source.dispose();
    });

    return { root, meshes, materials, uniforms, textures, tissueFractions };
  }

  private buildMaterial(
    profile: MaterialProfile,
    maps: { baseMap: THREE.Texture; normalMap: THREE.Texture; rmMap: THREE.Texture },
    uniforms: SeedShadingUniforms,
    flags: { syntheticRoughness: boolean; hasTissue: boolean },
  ) {
    const material = new THREE.MeshPhysicalNodeMaterial();

    // --- Baked maps -------------------------------------------------------
    material.normalMap = maps.normalMap;
    // The baked normal maps are aggressive; at full strength the endosperm reads
    // as coarse lumps rather than fine tissue. 0.82 keeps the relief without the
    // exaggeration.
    material.normalScale = new THREE.Vector2(0.82, 0.82);
    material.metalness = 0; // Seeds are dielectric without exception.

    // --- Node-driven surface response ------------------------------------
    material.colorNode = buildColorNode(maps.baseMap, uniforms, flags.hasTissue);
    material.roughnessNode = buildRoughnessNode(
      profile, maps.rmMap, maps.baseMap, this.quality.advancedShading, flags.syntheticRoughness,
    );
    material.emissiveNode = buildEmissiveNode(
      profile, maps.baseMap, uniforms, this.quality.advancedShading, flags.hasTissue,
    );

    // --- Dielectric specular ---------------------------------------------
    material.specularIntensity = Math.min(1, profile.specular * 1.18);
    material.specularColor = new THREE.Color(1, 0.98, 0.95);
    material.ior = 1.44; // plant cuticle and cell wall sit near this value

    // --- Waxy / fibrous outer layer --------------------------------------
    // Sheen models the broad, low-intensity highlight of a waxy cuticle, and at
    // high `fuzz` it stands in for the retroreflective look of cotton lint. It
    // is a whole extra BRDF lobe, so it is left switched off entirely where the
    // crop does not call for it — that compiles the lobe out of the shader
    // rather than evaluating it and multiplying by nearly zero.
    const sheenNode = buildSheenNode(profile, maps.baseMap);
    if (sheenNode) {
      material.sheen = 1;
      material.sheenNode = sheenNode;
      material.sheenColor = new THREE.Color(profile.sheenColor);
      material.sheenRoughnessNode = buildSheenRoughnessNode(profile);
    }

    // Clearcoat is deliberately not used. It costs a second full specular lobe,
    // and at the strengths this design wants (0.03–0.15) it was indistinguishable
    // from the rim lift the fresnel term in the emissive node already provides.

    // Opacity is animated during model transitions. depthWrite stays on so a
    // fading closed mesh shows only its front surface rather than its interior.
    material.transparent = false;
    material.depthWrite = true;
    material.opacity = 1;
    material.side = THREE.FrontSide;
    material.envMapIntensity = 1;

    return material;
  }

  /** Frees the shared fallback textures. Called once, on viewer teardown. */
  dispose() {
    this.fallbackRM.dispose();
    this.fallbackNormal.dispose();
    this.fallbackBase.dispose();
  }
}
