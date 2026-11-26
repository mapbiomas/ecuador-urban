/**
 * @name
 *      P02-training-samples.js
 *
 * @description
 *      Urban infrastructure cross-cutting theme - MapBiomas Ecuador Collection 4.
 *      Step 2: training samples of urban (24) and non-urban (27), for one
 *      classification region and one period.
 *
 *      1. Reads the classification area of the region and period (ROI) and
 *         optionally edits it with inclusion / exclusion polygons.
 *      2. Builds the stable reference inside the classification area:
 *           - 24 (urban):     stable urban pixels of the previous collection
 *                             (optionally restricted by an urban mask),
 *           - 27 (non-urban): stable non-urban pixels of the previous
 *                             collection where no reference layer shows urban.
 *         Polygons can change classes of the stable reference.
 *      3. Draws a stratified random set of points (`samples` per class).
 *      4. For each year of `yearsExport`, samples the mosaic of the year
 *         (all Landsat sensors except Landsat 9, plus terrain and the NUACI
 *         urban index computed here) at the same points.
 *      5. Exports one table with the samples of all the years.
 *
 *      The work is done by periods: set `period` and the years of that
 *      period in `yearsExport`.
 *
 * @usage
 *      1. Set PARAMS: region, period, years, samples and versions.
 *      2. (Optional) Draw polygons in the Code Editor and list them in PARAMS.
 *      3. Run, review the stable reference, the points and the classification
 *         area, and start the export task.
 *
 * @inputs
 *      - Classification area: <ROI_PATH>URBANA-REF-ACCUM-<COUNTRY>-<regionId>[-<period>]-<roi.version>  (P01)
 *      - Stable pixels of the previous collection: paths.pathUrbStablePixelsColAnt
 *      - Reference layers (sum): paths.pathUrbanaAllRefV2 (or GALAPAGOS_REFERENCES)
 *      - Annual mosaics (LULC step 1) and terrain data
 *
 * @outputs
 *      <paths.pathSamplesInfraAct>urban-<regionId>-<COUNTRY>-<period>-<outputVersion>
 *
 * @author
 *      João Siqueira, Emanuel Valero, Adrián Rodríguez (2025-01-27);
 *      modified by Fabricio Garcés (2026-03-13)
 *
 * @version
 *      1.0.0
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

  // true for the Galápagos regions: uses the reference layers of Galápagos
  // and removes from the feature space the terrain bands that are not
  // computed for the islands (slppost, shade_mask2).
  galapagos: true,

  // Period: p1 1985-1990, p2 1991-2000, p3 2001-2008, p4 2009-2025.
  period: 'p1',

  // Years of the period sampled on the mosaics.
  yearsExport: [1985, 1989, 1990],

  // Number of points per class.
  samples: {
    notUrban: 466,
    urban: 466
  },

  // Optional urban mask: stable urban pixels are kept only inside it.
  urbanMask: {
    use: false,
    path: 'projects/mapbiomas-ecuador/assets/AUXILIAR-DATA/RASTER/Ref10_MAATE_90'
  },

  // Classification area (ROI) exported by P01:
  // <ROI_PATH>URBANA-REF-ACCUM-<COUNTRY>-<regionId>[-<period>]-<version>
  roi: {
    withPeriod: false,              // true if P01 added the period to the name (P01 period.use)
    version: 999                    // P01 version
  },

  // Output version. It usually starts with the period number, e.g.
  // urban-40605-ECUADOR-p1-11, urban-40605-ECUADOR-p2-21.
  outputVersion: 999,

  // FeatureCollections drawn in the Code Editor whose features have the
  // properties 'original' and 'new' (classes 24 urban, 27 non-urban,
  // 0 not observed). They change the stable reference:
  //   to_urban:    adds urban inside the polygons,
  //   to_no_urban: adds non-urban inside the polygons (CAUTION: every pixel
  //                touched by the polygon can become a non-urban point).
  // Example: [to_urban, to_no_urban]
  remapAreas: [],

  // Edit the classification area. Features need the property 'value' = 1.
  classificationArea: {
    inclusion: [],                  // e.g. [inclusion]
    exclusion: [],                  // e.g. [exclusion]
    // Inclusion / exclusion polygons stored in an asset (properties
    // 'type' = 'inclusion' | 'exclusion' and 'periodo').
    useShapes: false,
    shapesPath: 'projects/mapbiomas-ecuador/assets/AUXILIAR-DATA/VECTOR/COLLECTION-4/ROI_URBAN_AMZ'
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

var GALAPAGOS_REFERENCES = 'projects/mapbiomas-ecuador/assets/MAPBIOMAS-LULC/COLECCION2/MUESTRAS/TRANSVERSALES/URBANA/STEP1_REGIONS/URBANA-REF-ACCUM-Galapagos-1';
var PLANET_NICFI = 'projects/planet-nicfi/assets/basemaps/americas';
// Folder of the classification areas (ROI) exported by P01.
var ROI_PATH = 'projects/mapbiomas-ecuador/assets/MAPBIOMAS-LULC/COLLECTION4/CROSS_CUTTING_THEMES/INFRAESTRUCTURE/STEP01-REGIONS/';
var GRID = 'projects/mapbiomas-raisg/DATOS_AUXILIARES/VECTORES/ECUADOR/grillaEcuador5km';

var URBAN = 24;
var NOT_URBAN = 27;

// Bands sampled for the classifier.
var FEATURE_SPACE = [
  'blue_median',
  'green_median',
  'red_median',
  'red_wet',
  'nir_median',
  'nir_wet',
  'swir1_median',
  'swir2_median',
  'ndvi_median',
  'ndvi_wet',
  'wefi_wet',
  'gcvi_wet',
  'sefi_median',
  'soil_median',
  'snow_median',
  'evi2_median',
  'ndwi_mcfeeters_median',
  'mndwi_median',
  'slope',
  'slppost',
  'elevation',
  'shade_mask2',
  'nuaci_median2'                   // Normalized Urban Areas Composite Index, computed here
];

// Terrain bands not computed for Galápagos.
var NOT_IN_GALAPAGOS = ['slppost', 'shade_mask2'];

// Sensors used in the mosaic of each year.
var SATELLITES = ['l4', 'l5', 'l7', 'lx', 'l8'];

var MOSAIC_VIS = { bands: ['swir1_median', 'nir_median', 'red_median'], gain: [0.08, 0.06, 0.2] };
var MOSAIC_VIS_2 = { bands: ['swir2_median', 'swir1_median', 'red_median'], gain: [0.1, 0.06, 0.1] };
var PLANET_VIS = { bands: ['R', 'G', 'B'], min: 350, max: 3000, gamma: 2.25 };
var REFERENCE_VIS = { bands: ['reference'], min: 23, max: 27, palette: ['000000', 'ff2b2b', 'c374ff'], opacity: 0.5 };
var POINT_COLORS = ee.Dictionary({ '24': palette[URBAN], '27': '560081' });


// =============================================================================
// 3. FUNCTIONS
// =============================================================================

/**
 * Merges a list of FeatureCollections (or Features) into one collection.
 */
function mergeAll(list) {
  return list.reduce(function (merged, item) {
    return merged.merge(ee.FeatureCollection(item));
  }, ee.FeatureCollection([]));
}

/**
 * Removes the exclusion polygons from `area` (1 / masked) and adds the
 * inclusion polygons (property 'value' = 1).
 */
function includeExclude(area, inclusion, exclusion) {
  var inclusionImage = inclusion.reduceToImage(['value'], ee.Reducer.first()).eq(1);
  var exclusionImage = exclusion.reduceToImage(['value'], ee.Reducer.first()).eq(1);

  area = area.where(exclusionImage.eq(1), 0).selfMask();

  return ee.Image(0)
    .where(area.eq(1), 1)
    .where(inclusionImage.eq(1), 1)
    .selfMask();
}

/**
 * Changes classes inside polygons ('original' -> 'new' properties).
 * Pixels that become 0 are masked.
 */
function remapWithPolygons(image, polygons) {
  polygons.forEach(function (polygon) {
    var remapped = polygon.map(function (feature) {
      var toNumber = function (item) { return ee.Number.parse(item); };
      var from = ee.String(feature.get('original')).split(',').map(toNumber);
      var to = ee.String(feature.get('new')).split(',').map(toNumber);
      return image.clip(feature).remap(from, to);
    });

    image = ee.ImageCollection(remapped).mosaic().unmask(image).rename('reference');
    image = image.mask(image.neq(0));
  });

  return image;
}

/**
 * Adds the NUACI urban index (band 'nuaci_median2', 0-255) computed from
 * NDVI, NDWI and NDBI, only where the reference layers show urban
 * (sum >= threshold); 1 elsewhere.
 */
function addNuaci(image, references, threshold) {
  var urbanReference = references.gte(threshold);

  var ndvi = image.expression('float(nir - red) / (nir + red)', {
    nir: image.select('nir_median'), red: image.select('red_median') });
  var ndwi = image.expression('float(swir1 - green) / (swir1 + green)', {
    swir1: image.select('swir1_median'), green: image.select('green_median') });
  var ndbi = image.expression('float(swir1 - nir) / (swir1 + nir)', {
    swir1: image.select('swir1_median'), nir: image.select('nir_median') });

  var nuaci = image.expression(
    'float(uNTL) * (1.0 - sqrt(pow((NDWI + 0.05), 2) + (pow((NDVI + 0.1), 2) + (pow((NDBI + 0.1), 2)))))',
    { uNTL: urbanReference, NDVI: ndvi, NDBI: ndbi, NDWI: ndwi }
  ).multiply(100).add(100).byte();

  nuaci = ee.Image(1).where(nuaci, nuaci).rename('nuaci_median2');

  return image.addBands(nuaci);
}


// =============================================================================
// 4. INPUTS
// =============================================================================

var region = ee.FeatureCollection(paths.pathRegClassInfraBufAct)
  .filter(ee.Filter.eq('id_regionC', PARAMS.regionId));

var regionMask = region
  .map(function (f) { return f.set('version', 1); })
  .reduceToImage(['version'], ee.Reducer.first());

var mosaics = ee.ImageCollection(paths.mosaicPacificoAct)
  .merge(ee.ImageCollection(paths.mosaicRaisgAct))
  .filterBounds(region);

var featureSpace = FEATURE_SPACE;
var references;

if (PARAMS.galapagos) {
  references = ee.Image(GALAPAGOS_REFERENCES);
  featureSpace = FEATURE_SPACE.filter(function (band) { return NOT_IN_GALAPAGOS.indexOf(band) === -1; });
} else {
  references = ee.Image(paths.pathUrbanaAllRefV2);
}

// Terrain (same versions as P03)
var dem = ee.Image('JAXA/ALOS/AW3D30_V1_1').select('AVE');
var slope = ee.Terrain.slope(dem).rename('slope');
var slppost = ee.Image('projects/mapbiomas-raisg/MOSAICOS/slppost2_30_v3').rename('slppost');
var shadeMask = ee.Image('projects/mapbiomas-raisg/MOSAICOS/shademask2_v3').rename('shade_mask2');

var regionPeriod = PARAMS.regionId + '-' + PARAMS.period;


// =============================================================================
// 5. CLASSIFICATION AREA AND STABLE REFERENCE
// =============================================================================

var roiName = 'URBANA-REF-ACCUM-' + PARAMS.country + '-' + PARAMS.regionId +
  (PARAMS.roi.withPeriod ? '-' + PARAMS.period : '') + '-' + PARAMS.roi.version;
var classArea = ee.Image(ROI_PATH + roiName).updateMask(regionMask);

classArea = includeExclude(classArea,
  mergeAll(PARAMS.classificationArea.inclusion),
  mergeAll(PARAMS.classificationArea.exclusion));

if (PARAMS.classificationArea.useShapes) {
  var shapes = ee.FeatureCollection(PARAMS.classificationArea.shapesPath)
    .filter(ee.Filter.eq('periodo', PARAMS.period));
  var inclusionShapes = shapes.filter(ee.Filter.eq('type', 'inclusion'));
  var exclusionShapes = shapes.filter(ee.Filter.eq('type', 'exclusion'));

  classArea = includeExclude(classArea, inclusionShapes, exclusionShapes).updateMask(regionMask);

  Map.addLayer(inclusionShapes, {}, 'Inclusion shapes', false);
  Map.addLayer(exclusionShapes, {}, 'Exclusion shapes', false);
}

var stablePixels = ee.Image(paths.pathUrbStablePixelsColAnt);

// Urban: stable urban pixels of the previous collection.
var urban = stablePixels.eq(URBAN).selfMask().updateMask(classArea);
if (PARAMS.urbanMask.use) {
  urban = urban.updateMask(ee.Image(PARAMS.urbanMask.path));
}

// Non-urban: stable non-urban pixels where no reference layer shows urban.
var notUrban = ee.Image(0)
  .where(classArea.eq(1), 1)
  .where(references.gte(1), 0)
  .updateMask(stablePixels.eq(NOT_URBAN).selfMask().updateMask(classArea))
  .selfMask();

var stableReference = ee.Image(0)
  .where(notUrban, NOT_URBAN)
  .where(urban.eq(1), URBAN)
  .updateMask(regionMask)
  .rename('reference')
  .updateMask(classArea);

stableReference = remapWithPolygons(stableReference, PARAMS.remapAreas).updateMask(classArea);

var points = stableReference
  .addBands(ee.Image.pixelLonLat())
  .stratifiedSample({
    numPoints: 0,
    classBand: 'reference',
    region: region.geometry().bounds(),
    scale: 30,
    seed: 1,
    geometries: true,
    dropNulls: true,
    classValues: [URBAN, NOT_URBAN],
    classPoints: [PARAMS.samples.urban, PARAMS.samples.notUrban]
  });


// =============================================================================
// 6. SAMPLES PER YEAR
// =============================================================================

Map.setOptions('SATELLITE');

if (PARAMS.planet.activate) {
  var nicfi = ee.ImageCollection(PLANET_NICFI).filterBounds(region);
  PARAMS.planet.months.forEach(function (month) {
    var start = ee.Date(month + '-01');
    var basemap = nicfi.filter(ee.Filter.date(start, start.advance(1, 'month'))).first();
    Map.addLayer(ee.Image(basemap).clip(region), PLANET_VIS, 'Planet ' + month, false);
  });
}

var samples = ee.FeatureCollection(PARAMS.yearsExport.map(function (year) {
  var mosaic = mosaics
    .filter(ee.Filter.eq('year', year))
    .filter(ee.Filter.inList('satellite', SATELLITES))
    .median()
    .addBands(dem.rename('elevation'))
    .addBands(slope)
    .addBands(slppost)
    .addBands(shadeMask)
    .updateMask(regionMask);

  mosaic = addNuaci(mosaic, references, 1);

  var mosaicSelected = mosaic
    .updateMask(mosaic.select('blue_median'))
    .select(featureSpace)
    .updateMask(classArea);

  Map.addLayer(mosaic, MOSAIC_VIS, 'Mosaic ' + year, false);
  Map.addLayer(mosaic, MOSAIC_VIS_2, 'Mosaic (swir2, swir1, red) ' + year, false);

  return stableReference
    .addBands(mosaicSelected)
    .sampleRegions({
      collection: points,
      properties: ['reference'],
      scale: 30,
      geometries: true,
      tileScale: 4
    })
    .map(function (feature) { return feature.set('year', year); });
})).flatten();

print('Feature space', featureSpace);
print('Samples per class', samples.aggregate_histogram('reference'));


// =============================================================================
// 7. MAP
// =============================================================================

Map.addLayer(region, {}, 'Region ' + PARAMS.regionId, false);
Map.addLayer(urban, { palette: ['d63000'], opacity: 0.7 }, 'Urban (stable)', false);
Map.addLayer(notUrban, { palette: ['8A2BE8'], opacity: 0.7 }, 'Non-urban (stable)', false);
Map.addLayer(stableReference, REFERENCE_VIS, 'Stable reference');

var styledPoints = ee.FeatureCollection(points).map(function (feature) {
  var color = POINT_COLORS.get(ee.Number(feature.get('reference')).format('%d'));
  return feature.set('style', { color: color, pointSize: 4 });
});
Map.addLayer(styledPoints.style({ styleProperty: 'style' }), {}, 'Points');

Map.addLayer(ee.FeatureCollection(GRID).style({ color: 'white', fillColor: '00000000' }), {}, 'Grid 5 km', false);
Map.addLayer(classArea, { palette: ['fcff00'], opacity: 0.3 }, 'Classification area ' + regionPeriod);


// =============================================================================
// 8. EXPORT
// =============================================================================

var fileName = 'urban-' + PARAMS.regionId + '-' + PARAMS.country + '-' + PARAMS.period + '-' + PARAMS.outputVersion;

Export.table.toAsset({
  collection: samples,
  description: fileName,
  assetId: paths.pathSamplesInfraAct + fileName   // path ends with '/'
});
