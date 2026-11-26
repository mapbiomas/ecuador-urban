/**
 * @name
 *      P01-reference-roi.js
 *
 * @description
 *      Urban infrastructure cross-cutting theme - MapBiomas Ecuador Collection 4.
 *      Step 1: builds the urban area of interest (ROI) of one classification
 *      region from external reference layers.
 *
 *      1. Each reference layer (previous collection, ESA, ESRI, World
 *         Settlement Footprint, MAATE maps, building presence...) becomes a
 *         binary image: 1 where it shows urban / built-up area.
 *      2. The layers chosen in `references` are added: a pixel is part of the
 *         ROI if at least one of them marks it as urban.
 *      3. Optional spatial filter: groups smaller than `spatialFilter.minPixels`
 *         connected pixels are removed.
 *      4. A buffer is added around the ROI (`buffer` meters). With
 *         `proportionalBuffer`, groups of at least `threshold` pixels get
 *         `buffer` meters and smaller groups get `lowerBuffer` meters.
 *      5. Exports the ROI (1 = area where urban can be classified).
 *
 * @usage
 *      1. Set PARAMS: region, references, filter, buffer and version.
 *      2. Run, review the reference layers and "ROI" over the mosaics and
 *         start the export task(s).
 *
 * @inputs
 *      Reference layers listed in REFERENCE_LAYERS (section 3).
 *
 * @outputs
 *      <OUTPUT_PATH>URBANA-REF-ACCUM-<COUNTRY>-<regionId>[-<period>]-<version>
 *      (optional copy to Google Drive)
 *
 * @author
 *      MapBiomas Ecuador team (EcoCiencia)
 *
 * @version
 *      1.0.0 (2026)
 *
 * @theme
 *      Urban infrastructure
 *
 * @collection
 *      4
 */


// =============================================================================
// 1. PARAMETERS
// =============================================================================

var PARAMS = {
  country: 'ECUADOR',
  regionId: 40908,                  // Infrastructure classification region (field 'id_regionC')

  // Reference layers added to build the ROI (names of REFERENCE_LAYERS):
  //   Ref1_stable_pixel_of_urban_ColAnt
  //   Ref2_accumulated_of_urban_ColAnt
  //   Ref3_ESRI_Built_Area
  //   Ref4_ESA_WorldCover_project_2020_Built_up
  //   Ref5_World Settlement Footprint 2015
  //   Ref6_World Settlement Footprint 2019
  //   Ref7_World Settlement Footprint Evolution 1985-2015
  //   Ref8_Mapa_densidad_población_alta_resolución_CIESIN_Facebook
  //   Ref9_Global_land_cover_and_land_use_2019
  //   Ref10_Global_land_cover_and_land_use_2020
  //   Ref11_MAATE_90
  //   Ref12_MAATE_00
  //   Ref13_MAATE_08
  //   Ref14_MAATE_14_22
  //   Ref15_building_presence_16_23
  references: [
    'Ref3_ESRI_Built_Area',
    'Ref5_World Settlement Footprint 2015'
  ],

  // Optional: remove groups with fewer connected pixels than minPixels.
  spatialFilter: {
    use: true,
    minPixels: 10
  },

  // Buffer (m) around the ROI.
  buffer: 60,

  // Optional: buffer according to the size of each group of pixels.
  //   use: false -> `buffer` meters around every group.
  //   use: true  -> groups with >= threshold pixels get `buffer` meters,
  //                 smaller groups get `lowerBuffer` meters.
  proportionalBuffer: {
    use: true,
    threshold: 500,
    lowerBuffer: 30
  },

  // Optional: add a period to the output name.
  //   p1: 1985-1990, p2: 1991-2000, p3: 2001-2008, p4: 2009-2025
  period: {
    use: false,
    name: 'p2'
  },

  version: 999,

  // true: also export a copy to Google Drive (folder DRIVE_FOLDER).
  exportDrive: true,

  // Reference images for the visual review.
  mosaics: {
    activate: true,
    yearsPreview: [1985, 1986, 1987, 1988, 1989, 1990]
  },

  // Planet NICFI monthly basemaps (requires access to the NICFI program).
  planet: {
    activate: false,
    months: ['2022-01', '2022-02', '2022-03', '2022-07', '2022-12', '2021-12']   // 'YYYY-MM'
  }
};


// =============================================================================
// 2. MODULES, ASSETS AND CONSTANTS
// =============================================================================

var paths = require('users/mapbiomasecuador/LULC:COLECCION4/05-modules/CollectionDirectories.js').paths;
var palette = require('users/mapbiomasecuador/LULC:MODULES/Palettes.js').get('EcuadorCol4');

var OUTPUT_PATH = 'projects/mapbiomas-ecuador/assets/MAPBIOMAS-LULC/COLLECTION4/CROSS_CUTTING_THEMES/INFRAESTRUCTURE/STEP01-REGIONS/';
var DRIVE_FOLDER = 'EXPORT-MAPBIOMAS';
var PLANET_NICFI = 'projects/planet-nicfi/assets/basemaps/americas';

var URBAN = 24;
var MAX_PATCH_SIZE = 1000;          // maximum group size counted by connectedPixelCount

var CLASS_VIS = { min: 0, max: palette.length - 1, palette: palette };
var MOSAIC_VIS = { bands: ['swir1_median', 'nir_median', 'red_median'], gain: [0.08, 0.06, 0.2] };
var PLANET_VIS = { bands: ['R', 'G', 'B'], min: 350, max: 3000, gamma: 2.25 };
var BUILT_VIS = { palette: ['ff0000'] };
var WSF_EVO_VIS = { min: 1985, max: 2015, palette: ['1a9850', '66bd63', 'a6d96a', 'd9ef8b', 'ffffbf', 'fee08b', 'fdae61', 'f46d43', 'd73027'] };
var POPULATION_VIS = { palette: ['fff5f0', 'fee0d2', 'fcbba1', 'fc9272', 'fb6a4a', 'ef3b2c', 'cb181d', 'a50f15', '67000d'] };


// =============================================================================
// 3. REFERENCE LAYERS
// =============================================================================
// Each entry: image where urban / built-up area has a non-zero value (masked
// or 0 elsewhere) and the visualization used on the map.

// Previous collection: urban (24) in every year (stable) or in any year (accumulated).
var previousUrban = ee.Image(paths.integrationPublicColAnt).eq(URBAN);

// Global Land Cover and Land Use (GLAD).
var glc2019 = ee.ImageCollection('projects/glad/GLCmap2019').mosaic();
var glc2020 = ee.Image('projects/glad/GLCLU2020/LCLUC_2020');

var REFERENCE_LAYERS = {
  'Ref1_stable_pixel_of_urban_ColAnt': {
    image: previousUrban.reduce('min').multiply(URBAN).selfMask(), vis: CLASS_VIS },
  'Ref2_accumulated_of_urban_ColAnt': {
    image: previousUrban.reduce('max').multiply(URBAN).selfMask(), vis: CLASS_VIS },
  'Ref3_ESRI_Built_Area': {
    image: ee.ImageCollection('projects/sat-io/open-datasets/landcover/ESRI_Global-LULC_10m').mosaic().eq(7).multiply(URBAN).selfMask(), vis: CLASS_VIS },
  'Ref4_ESA_WorldCover_project_2020_Built_up': {
    image: ee.ImageCollection('ESA/WorldCover/v100').first().eq(50).multiply(URBAN).selfMask(), vis: CLASS_VIS },
  'Ref5_World Settlement Footprint 2015': {
    image: ee.ImageCollection('projects/sat-io/open-datasets/WSF/WSF_2015').mosaic(), vis: BUILT_VIS },
  'Ref6_World Settlement Footprint 2019': {
    image: ee.ImageCollection('projects/sat-io/open-datasets/WSF/WSF_2019').mosaic(), vis: BUILT_VIS },
  'Ref7_World Settlement Footprint Evolution 1985-2015': {
    image: ee.ImageCollection('projects/sat-io/open-datasets/WSF/WSF_EVO').mosaic(), vis: WSF_EVO_VIS },
  'Ref8_Mapa_densidad_población_alta_resolución_CIESIN_Facebook': {
    image: ee.ImageCollection('projects/sat-io/open-datasets/hrsl/hrslpop').median(), vis: POPULATION_VIS },
  'Ref9_Global_land_cover_and_land_use_2019': {
    image: glc2019.updateMask(glc2019.gt(240).and(glc2019.lte(249))), vis: BUILT_VIS },
  'Ref10_Global_land_cover_and_land_use_2020': {
    image: glc2020.updateMask(glc2020.eq(250)), vis: BUILT_VIS },
  'Ref11_MAATE_90': {
    image: ee.Image('projects/mapbiomas-ecuador/assets/AUXILIAR-DATA/RASTER/Ref10_MAATE_90'), vis: CLASS_VIS },
  'Ref12_MAATE_00': {
    image: ee.Image('projects/mapbiomas-ecuador/assets/AUXILIAR-DATA/RASTER/Ref11_MAATE_00'), vis: CLASS_VIS },
  'Ref13_MAATE_08': {
    image: ee.Image('projects/mapbiomas-ecuador/assets/AUXILIAR-DATA/RASTER/Ref12_MAATE_08'), vis: CLASS_VIS },
  'Ref14_MAATE_14_22': {
    image: ee.Image('projects/mapbiomas-ecuador/assets/AUXILIAR-DATA/RASTER/Ref13_MAATE_14_22'), vis: CLASS_VIS },
  'Ref15_building_presence_16_23': {
    image: ee.Image('projects/mapbiomas-ecuador/assets/AUXILIAR-DATA/RASTER/Ref15_building_presence_16_23'), vis: CLASS_VIS }
};

/**
 * 1 where the reference has a non-zero value, 0 elsewhere.
 */
function toBinary(image, name) {
  return ee.Image(0).where(image.selfMask(), 1).rename(name);
}

/**
 * 1 within `distance` meters of the pixels of `source`, masked elsewhere.
 */
function bufferArea(source, distance) {
  var near = ee.Image(1).cumulativeCost({ source: source, maxDistance: distance }).lt(distance);
  return ee.Image(0).where(near.eq(1), 1).selfMask();
}


// =============================================================================
// 4. REGION AND REVIEW LAYERS
// =============================================================================

var region = ee.FeatureCollection(paths.pathRegClassInfraAct)
  .filter(ee.Filter.eq('id_regionC', PARAMS.regionId));

var regionMask = region
  .map(function (f) { return f.set('version', 1); })
  .reduceToImage(['version'], ee.Reducer.first());

Map.addLayer(region, {}, 'Region ' + PARAMS.regionId, false);

if (PARAMS.mosaics.activate) {
  var mosaics = ee.ImageCollection(paths.mosaicRaisgAct)
    .merge(ee.ImageCollection(paths.mosaicPacificoAct))
    .filter(ee.Filter.eq('country', PARAMS.country))
    .filterBounds(region);

  PARAMS.mosaics.yearsPreview.forEach(function (year) {
    var mosaic = mosaics.filter(ee.Filter.eq('year', year)).mosaic().clip(region);
    Map.addLayer(mosaic, MOSAIC_VIS, 'Mosaic ' + year, false);
  });
}

if (PARAMS.planet.activate) {
  var nicfi = ee.ImageCollection(PLANET_NICFI).filterBounds(region);
  PARAMS.planet.months.forEach(function (month) {
    var start = ee.Date(month + '-01');
    var basemap = nicfi.filter(ee.Filter.date(start, start.advance(1, 'month'))).first();
    Map.addLayer(ee.Image(basemap).clip(region), PLANET_VIS, 'Planet ' + month, false);
  });
}

// All reference layers, hidden (last in the list = top of the layer list).
Object.keys(REFERENCE_LAYERS).reverse().forEach(function (name) {
  Map.addLayer(REFERENCE_LAYERS[name].image, REFERENCE_LAYERS[name].vis, name, false);
});


// =============================================================================
// 5. ROI
// =============================================================================

// Number of selected references that mark each pixel as urban.
var referenceCount = ee.Image.cat(PARAMS.references.map(function (name) {
  return toBinary(REFERENCE_LAYERS[name].image, name);
}))
  .reduce('sum')
  .selfMask()
  .updateMask(regionMask);

Map.addLayer(referenceCount,
  { min: 0, max: PARAMS.references.length, palette: ['fff829', 'ffce45', 'ff920a', 'ff6e19', 'ff0000', 'b30000'] },
  'Number of references');

var roi = referenceCount.gte(1).updateMask(regionMask).toUint8().reproject('EPSG:4326', null, 30);

// Size of each group of ROI pixels (before the spatial filter).
var patchSize = roi.connectedPixelCount(MAX_PATCH_SIZE).rename('connected');

if (PARAMS.spatialFilter.use) {
  Map.addLayer(patchSize, { min: 1, max: 100, palette: ['b90000', 'ff0000', 'ffbf10', 'f2ff1b', '23ff47', '10c9ff'] }, 'Group size (pixels)', false);
  roi = roi.mask(patchSize.gte(PARAMS.spatialFilter.minPixels));
  Map.addLayer(roi, {}, 'ROI after spatial filter', false);
}

var output;

if (PARAMS.proportionalBuffer.use) {
  var largeGroups = roi.mask(patchSize.gte(PARAMS.proportionalBuffer.threshold)).selfMask();
  var smallGroups = roi.mask(patchSize.lt(PARAMS.proportionalBuffer.threshold)).selfMask();

  output = ee.Image(0)
    .where(bufferArea(largeGroups, PARAMS.buffer), 1)
    .where(bufferArea(smallGroups, PARAMS.proportionalBuffer.lowerBuffer), 1)
    .updateMask(regionMask)
    .selfMask();
} else {
  output = bufferArea(roi, PARAMS.buffer).updateMask(regionMask);
}

Map.addLayer(output, { palette: ['d60000'] }, 'ROI (export)');


// =============================================================================
// 6. EXPORT
// =============================================================================

var outputName = 'URBANA-REF-ACCUM-' + PARAMS.country + '-' + PARAMS.regionId +
  (PARAMS.period.use ? '-' + PARAMS.period.name : '') + '-' + PARAMS.version;

if (PARAMS.exportDrive) {
  Export.image.toDrive({
    image: output,
    description: 'ACUMULADO_AREAS_URBANAS_sel-' + PARAMS.country + '-' + PARAMS.version,
    folder: DRIVE_FOLDER,
    region: region.geometry().bounds(),
    crs: 'EPSG:4326',
    scale: 30,
    maxPixels: 1e13,
    shardSize: 1024
  });
}

Export.image.toAsset({
  image: output.set({ version: PARAMS.version, region: PARAMS.regionId }),
  description: outputName,
  assetId: OUTPUT_PATH + outputName,
  pyramidingPolicy: { '.default': 'mode' },
  region: region.geometry().bounds(),
  crs: 'EPSG:4326',
  scale: 30,
  maxPixels: 1e13
});
