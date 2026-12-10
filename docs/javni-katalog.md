# Javni katalog: kako dodaš izdelek

Javni katalog je del kode in ga vidijo vsi uporabniki. Osebni katalog (tabela
`equipment_types`) ostane: vsak uporabnik si lahko izdelek iz javnega kataloga kopira in ga
dopolni ali doda svoje tipe.

## Koraki

1. **Model** (neobvezno, `.glb`) shrani v `public/library/<proizvajalec>/`, npr.
   `public/library/viessmann/Vitocal-250-A_IDU-A.glb`. Mapa: male črke, številke in `-`.
   Ime datoteke: črke, številke, `.`, `_`, `-` (brez presledkov).
2. **Izmeri model:**

   ```
   node scripts/measure-model.mjs public/library/viessmann/Vitocal-250-A_IDU-A.glb
   ```

   Izpiše `bounds` (prepiši jih v izdelek) in mere š × g × v. Mere preveri v dokumentaciji
   proizvajalca: veljajo mere tipa, model je samo slika.

3. **Izdelek** vpiši v `src/catalog/public/<proizvajalec>.ts` (vzorec: `viessmann.ts`).
   Nov proizvajalec: novo datoteko dodaj v seznam v `src/catalog/public/index.ts`.
   - `id`: enoličen, nikoli ga ne spreminjaj (npr. `viessmann-vitocal-250-a-idu-a`).
   - `tagPrefix`: predpona oznak (`HP`, `IDU`, `CYL` …).
   - `shape`: `box` (širina, globina, višina) ali `cylinder` (premer, višina), mm.
   - `mounting`: `floor` ali `wall`.
   - `ports`: priključki iz navodil proizvajalca. Položaj v lokalnih koordinatah naprave
     (izhodišče v središču tlorisa spodaj; x desno, +y hrbet, −y spredaj, z gor), smer
     (`+x`, `-x`, `+y`, `-y`, `+z`, `-z`), sistem (`supply`, `return`, `dhw`, `cold`),
     `size` (besedilo, npr. `DN25`) in `outerDiameter` (mm, potreben za cevi).
   - `clearances`: servisni odmiki iz navodil (`front`, `back`, `left`, `right`, `top`).
   - `model.rotation`: 0/90/180/270, da je sprednja stran modela spredaj.
   - `simplified: true` (pri izdelku, ne pri tipu): poenostavljen model s približnimi
     merami; katalog ga označi z »poenostavljeno«.
4. Zaženi `npm test`: test preveri, da je vsak izdelek veljaven, da so id-ji enolični in da
   datoteka modela obstaja.

Sprememba izdelka ne spremeni že postavljenih naprav v projektih (te imajo svojo kopijo tipa).

## Stisnjeni modeli (Draco) in os Z navzgor

- Modeli s stiskanjem Draco (`KHR_draco_mesh_compression`) se naložijo z dekoderjem, ki ga
  streže aplikacija (`public/draco/`, kopija `three/examples/jsm/libs/draco/gltf/`; test
  preveri, da se ujema z nameščenim three.js). Ob posodobitvi three.js datoteke kopiraj znova.
- `scripts/measure-model.mjs` Draca ne more dekodirati (potrebuje Web Worker); pri takih
  datotekah izmeri obseg iz min/max akcesorjev POSITION. Preveri ga v brskalniku
  (»Prevzemi mere iz modela« v obrazcu tipa).
- Nekatere knjižnice BIM izvozijo GLB z osjo Z navzgor (glTF zahteva Y). Tak model obrni z
  `node scripts/glb-z-up.mjs <vhod.glb> <izhod.glb>`: doda samo korensko vozlišče z
  rotacijo, geometrija ostane nespremenjena.

## Licence modelov

Modeli Samsung (`public/library/samsung/`) so poenostavljeni modeli iz
`files/tools/samsung_models.py`: mere ohišij in premeri cevi so iz Samsungovega servisnega
priročnika, položaji priključkov so ocena (preveri jih v navodilih za montažo). Cevi
hladiva izstopijo iz hrbta notranje enote naravnost v steno; priključka sta na obeh enotah
drug nad drugim (kapljevina zgoraj), ventila zunanje enote zadaj ob steni, zato tečeta cevi
kot en snop. Zunanji premer cevi kondenza (20 mm) je vnesel uporabnik.

Modeli Viessmann in Reflex so s portalov proizvajalcev (Viessmann, Reflex BIM Library).
**Pogoji uporabe še niso preverjeni**; preveri jih pred javno objavo aplikacije. Generični
modeli (`public/library/generic/`) so poenostavljeni modeli, narejeni po tehničnih listih.
