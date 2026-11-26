/**
 * @name
 *      P04-stack-multiband.js
 *
 * @description
 *      Urban infrastructure cross-cutting theme - MapBiomas Ecuador Collection 4.
 *      Step 4: stacks the annual urban classifications of one region (P03)
 *      into a single multiband image, one band per year ('classification_<year>').
 *
 *      The stack can combine two sources:
 *        - years taken from the previous collection (one multiband image),
 *        - new years classified with P03 (one image per year).
 *      If a year is in both, the new classification replaces the previous one.
 *
 * @usage
 *      1. Set PARAMS: region, years from each source and versions.
 *      2. Run, review the preview years and start the export task.
 *
 * @inputs
 *      - New years: <CURRENT_COLLECTION_PATH>URBAN-<regionId>-<year>-<currentCollectionVersion>
 *      - Previous collection (optional): <PARAMS.previousCollectionPath><COUNTRY>-<regionId>-<previousCollectionVersion>
 *
 * @outputs
 *      <paths.pathClassificationInfraAct><COUNTRY>-<regionId>-<outputVersion>
 *      bands 'classification_<year>': 24 = urban, 27 = non-urban.
 *
 * @author
 *      Fabricio Garcés - EcoCiencia
 *
 * @version
 *      1.0.0 (2026-04-16)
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

  regionId: 40101,                  // Infrastructure classification region (field 'id_regionC')

  // New years, classified with P03. Years with no mosaic for the region
  // have no classification and are left out (e.g. 1985 and 1992 in 40101):
  // they are filled by the gap fill in the next step.
  newYears: [
    1986, 1987, 1988, 1989, 1990, 1991,
    1993, 1994, 1995, 1996, 1997, 1998, 1999, 2000,
    2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008,
    2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016,
    2017, 2018, 2019, 2020, 2021, 2022, 2023,
    2024, 2025
  ],
  currentCollectionVersion: 998,    // P03 (outputVersion of P03)

  // Years taken from the previous collection. [] = none.
  previousCollectionYears: [],
  previousCollectionVersion: 1,
  previousCollectionPath: 'projects/mapbiomas-ecuador/assets/MAPBIOMAS-LULC/COLLECTION3/CROSS_CUTTING_THEMES/INFRAESTRUCTURE/STEP3_CLASSIFICATION/clasificacion-ft/',   // must end with '/'

  yearsPreview: [2023, 2024, 2025],

  outputVersion: 997,

  // *** CAUTION *** true deletes the existing asset with the same name before exporting.
  overwrite: false
};


// =============================================================================
// 2. MODULES, ASSETS AND CONSTANTS
// =============================================================================

var paths = require('users/mapbiomasecuador/LULC:COLECCION4/05-modules/CollectionDirectories.js').paths;
var palette = require('users/mapbiomasecuador/LULC:MODULES/Palettes.js').get('EcuadorCol4');

// Folder of the P03 classifications.
var CURRENT_COLLECTION_PATH = 'projects/mapbiomas-ecuador/assets/MAPBIOMAS-LULC/COLLECTION4/CROSS_CUTTING_THEMES/INFRAESTRUCTURE/STEP03-CLASSIFICATION/preliminar/';

function bandNames(years) {
  return years.map(function (year) { return 'classification_' + year; });
}


// =============================================================================
// 3. STACK
// =============================================================================

var region = ee.FeatureCollection(paths.pathRegClassInfraBufAct)
  .filter(ee.Filter.eq('id_regionC', PARAMS.regionId));

var regionMask = region
  .map(function (f) { return f.set('version', 1); })
  .reduceToImage(['version'], ee.Reducer.first());

// New years: one image per year, band 'classification_<year>'.
var newYearsImage = ee.Image.cat(PARAMS.newYears.map(function (year) {
  return ee.Image(CURRENT_COLLECTION_PATH + 'URBAN-' + PARAMS.regionId + '-' +
    year + '-' + PARAMS.currentCollectionVersion).updateMask(regionMask);
})).byte();

var stack = newYearsImage;

// Previous years; new years replace them if repeated.
if (PARAMS.previousCollectionYears.length > 0) {
  stack = ee.Image(PARAMS.previousCollectionPath + PARAMS.country + '-' + PARAMS.regionId + '-' +
    PARAMS.previousCollectionVersion)
    .select(bandNames(PARAMS.previousCollectionYears))
    .updateMask(regionMask)
    .byte()
    .addBands(newYearsImage, null, true);
}

stack = stack.set({
  regions: PARAMS.regionId.toString(),
  country: PARAMS.country,
  version: PARAMS.outputVersion,
  step: 'stack multiband'
});

print('Stack', stack);


// =============================================================================
// 4. MAP
// =============================================================================

Map.addLayer(region.style({ fillColor: 'FF000000', color: 'FF0000' }), {}, 'Region ' + PARAMS.regionId, false);

PARAMS.yearsPreview.forEach(function (year) {
  // Whole image with the year in `bands`: the Inspector shows every year.
  var vis = { bands: 'classification_' + year, min: 0, max: palette.length - 1, palette: palette };
  Map.addLayer(stack, vis, 'Stack ' + year);
});


// =============================================================================
// 5. EXPORT
// =============================================================================

var fileName = PARAMS.country + '-' + PARAMS.regionId + '-' + PARAMS.outputVersion;
var assetId = paths.pathClassificationInfraAct + fileName;   // path ends with '/'

if (PARAMS.overwrite) {
  try {
    ee.data.deleteAsset(assetId);
  } catch (error) {
    print('Nothing to delete: ' + assetId);
  }
}

Export.image.toAsset({
  image: stack.byte().reproject('EPSG:4326', null, 30),
  description: fileName,
  assetId: assetId,
  scale: 30,
  pyramidingPolicy: { '.default': 'mode' },
  maxPixels: 1e13,
  region: region.geometry().bounds()
});
