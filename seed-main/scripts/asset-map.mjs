/**
 * Seed Atlas — source asset registry.
 *
 * The repository ships each seed's artwork under opaque UUID filenames. Every
 * image was inspected visually and assigned the educational role it depicts;
 * this file is the single record of that mapping. Roles:
 *
 *   hero          cut-away anatomical illustration (right panel + embryo card)
 *   plant         the whole crop plant (seed-type card)
 *   storage       the food-storage tissue — flour, starch, split cotyledons
 *   germination   the staged sprouting sequence
 *   geography     the watercolour distribution map
 *   uses          harvested products: food, oil, fibre, feed
 *   seed          studio photograph of the single seed (seed-library row)
 *
 * `seed` arrived later than the rest and was dropped into public/seeds/, which
 * is pipeline *output* and would have been overwritten by the next asset build.
 * The files were moved here alongside the other sources.
 */
export const SOURCE_IMAGES = {
  maize: {
    seed:        'e4aae04f-42d4-4170-a161-745b37d55fac.png',
    hero:        'f98ff933-9734-43ea-9634-fb9a15c4dd01.png',
    plant:       'b361ccab-f057-46d0-8cfe-ddcf4bdf8eb8.png',
    storage:     'd7cde788-6955-4c77-845f-9abdf39bb38e.png',
    germination: '5767015f-1f52-44ec-8602-13a82ed743f1.png',
    geography:   '41b471e9-375f-4436-a201-197bdd2ef81c.png',
    uses:        'a9731c6a-b567-4382-90aa-f239bb48573a.png',
  },
  wheat: {
    seed:        '4b6274e0-1235-421f-ae75-fa89efed1618.png',
    hero:        '8cef0395-d3e0-4509-984b-88b3e34f1ae6.png',
    plant:       '2d7da5fd-6e05-4b50-8a8f-232aa4710447.png',
    storage:     'f2e5550b-08c2-42f7-95bd-cfeabb9991a6.png',
    germination: '4c6a6380-22c5-4c3e-b100-a38cd793b5c6.png',
    geography:   '21d44dc6-39ed-4ab8-adbd-68dfd5b924eb.png',
    uses:        '74f93371-49ad-44b1-ae30-381eae514f6e.png',
  },
  rice: {
    seed:        '62c271d0-4a06-4148-99e0-6bd381851fa7.png',
    hero:        '5515f992-20a8-4379-97c1-a4f74b3d7d66.png',
    plant:       'ae4b2d7a-4278-4cfd-ac0e-c748d058e671.png',
    storage:     '6f4b78ef-d6f6-4cea-b600-d7a037d46db1.png',
    germination: '6dc24928-61ca-4a86-8255-55727f71ae8a.png',
    geography:   'add3f5ef-0be9-48ae-9116-1262af8739db.png',
    uses:        'c8dcd21c-89a3-42b0-b092-61587b08b66a.png',
  },
  bean: {
    seed:        '6cc89c09-08b1-4118-8409-c0069036a6ca.png',
    hero:        '6cd7bca8-f229-4d22-a536-8b8ebc096fbc.png',
    plant:       '214bfbac-9394-4522-8d14-df500d21e296.png',
    storage:     '2a41f7e8-d67b-42f4-b203-2dd1d95f818d.png',
    germination: '4776365c-b504-4f85-875b-3bb024277dfb.png',
    geography:   '1e24b253-af62-4777-a7cb-01466a000e90.png',
    uses:        'b618788d-bd51-4481-863c-bcd5bdb5d53b.png',
  },
  sunflower: {
    seed:        '21ad82dc-eb81-477d-aff2-44ccc57dc551.png',
    hero:        '4dff7042-ce36-4b3f-925f-76fb8efddd1c.png',
    plant:       '853c17ff-eeae-4b1a-95ab-3af31c5c80d2.png',
    storage:     '73ac450f-e1d3-4658-8efb-387eba7c6088.png',
    germination: 'ee50e890-3db4-4854-b83f-de49368a11dd.png',
    geography:   '32b14afe-d2e4-48bb-a450-86818dbf1c0d.png',
    uses:        '01ce65c6-cf72-498f-9c25-d5b9b3c423a3.png',
  },
  pea: {
    seed:        'ec6248e8-a86d-4a99-a893-20f44976f24c.png',
    hero:        '46995c6d-7f4e-4011-9dd2-c0637126d125.png',
    plant:       'f30c51b3-03dd-4747-b17d-a2eff59a86bc.png',
    storage:     '6643eca0-573e-4a16-b817-16ea5f9e418d.png',
    germination: 'd5e797a5-9ef0-4520-9b42-f7b5125f3989.png',
    geography:   'fe80f905-f262-4e0a-9813-9dfde3cf3c53.png',
    uses:        'c37ef461-5d98-4d65-86f1-17811b0664e4.png',
  },
  soybean: {
    seed:        '687c71e5-dfc7-46ba-bb3f-35755f24e478.png',
    hero:        'c8717479-e13e-49fe-b7df-829db5cbf971.png',
    plant:       '39470454-3a14-4061-9b58-36dbdee4c70f.png',
    storage:     '98bdf31f-eeac-4504-b2e8-07725b6f4862.png',
    germination: '2c60d28e-e9d5-413d-9454-2c8501e8c2b8.png',
    geography:   'da91d2e6-83a5-461e-87d0-405eb5a1ddb5.png',
    uses:        '9c385d7e-4dde-406e-8a17-482fba007b2d.png',
  },
  cotton: {
    seed:        'e02fe256-d524-4c77-89e9-2a69f2209241.png',
    hero:        '4354dd0d-e0d4-48c0-89d2-e0d64d940abb.png',
    plant:       '25ee8e0e-0f4a-4aa8-a1d0-e5369b93bd7e.png',
    storage:     'fd307dd5-ba4b-4bc8-8d16-91efeb7b0359.png',
    germination: '8ec662ab-2b48-4089-b857-e8702c72172b.png',
    geography:   '6cdf290f-9fc7-4a9c-8b82-30939394bb27.png',
    uses:        'e610a20b-41b4-41f4-9578-540be7d7189c.png',
  },
};

export const SEED_ORDER = ['maize', 'wheat', 'rice', 'bean', 'sunflower', 'pea', 'soybean', 'cotton'];
