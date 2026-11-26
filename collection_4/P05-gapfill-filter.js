/**
 * @name
 *      P05-gapfill-filter.js
 *
 * @description
 *      Urban infrastructure cross-cutting theme - MapBiomas Ecuador Collection 4.
 *      Step 5: gap fill filter. Fills the years with no mosaic data using the
 *      classification of the neighboring years.
 *
 *      1. Reads the stack of one region (P04). Only pixels classified in at
 *         least one year are processed ("classified area"); inside it, any
 *         empty value becomes 27 (other).
 *      2. Optional exclusions: the classification of the excluded years, and
 *         of the excluded classes in every year, is discarded (it becomes a
 *         gap and is replaced by the gap fill).
 *      3. Years of the range missing from the stack (years with no mosaic
 *         for the region, not classified in P03) are added with class 27;
 *         as they have no mosaic data, step 4 turns them into gaps.
 *      4. Pixels with no mosaic data in a year become a gap (years with no
 *         mosaic at all are a gap everywhere).
 *      5. Gap fill in two passes:
 *           - backward (tn -> t0): a gap takes the class of the next year,
 *           - forward  (t0 -> tn): gaps left at the end of the series take
 *             the class of the previous year.
 *
 *      6. Also exports a metadata image: for each year, the year whose
 *         class was used (the same year, or the neighbor that filled it).
 *
 *      Example of one pixel (- = no mosaic data):
 *          input:     24   24    -    -   27   27    -
 *          output:    24   24   27   27   27   27   27
 *          metadata: 2000 2001 2004 2004 2004 2005 2005
 *
 * @usage
 *      1. Set PARAMS: region, input folder, years, versions and exclusions.
 *      2. Run, review the preview years (mosaic, original, no-data mask,
 *         gap fill) and start the export task.
 *
 * @inputs
 *      - Stack (P04): image of the input folder with the properties
 *        regions = <regionId>, version = <inputVersion>, step = 'stack multiband'
 *      - Annual mosaics (paths.mosaicRaisgAct and paths.mosaicPacificoAct).
 *
 * @outputs
 *      <paths.pathClassificationInfraActFilter><COUNTRY>-<regionId>-<outputVersion>
 *      bands 'classification_<year>': 24 = urban, 27 = non-urban.
 *      <paths.pathClassificationInfraActFilter><COUNTRY>-<regionId>-<outputVersion>-metadata
 *      bands 'classification_<year>': year of the class used (int16).
 *
 * @author
 *      MapBiomas Ecuador team (EcoCiencia)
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
  regionId: 40906,                  // Infrastructure classification region (field 'id_regionC')

  // Input folder: 'classification' (stack of P04) or 'classification-ft'
  // (filtered images, to run the gap fill again).
  inputCollection: 'classification',

  // First and last year of the output. Must include every year of the input stack.
  years: { first: 1985, last: 2025 },

  yearsPreview: [2000, 2006, 2015, 2025],

  inputVersion: 997,                // P04 stack (outputVersion of P04)
  outputVersion: 996,

  // Classification discarded and replaced by the gap fill.
  exclusion: {
    classes: [],                    // classes discarded in every year, e.g. [24]
    years: []                       // years discarded with all classes, e.g. [2012]
  },

  // *** CAUTION *** true deletes the existing asset with the same name before exporting.
  overwrite: false
};


// =============================================================================
// 2. MODULES, ASSETS AND CONSTANTS
// =============================================================================

var paths = require('users/mapbiomasecuador/LULC:COLECCION4/05-modules/CollectionDirectories.js').paths;
var palette = require('users/mapbiomasecuador/LULC:MODULES/Palettes.js').get('EcuadorCol4');

var OTHER = 27;

var MOSAIC_VIS = { bands: ['swir1_median', 'nir_median', 'red_median'], gain: [0.085, 0.05, 0.25] };
var NO_DATA_VIS = { min: 0, max: 1, palette: ['000000', 'ff0000'] };
var METADATA_PALETTE = ['ffffe5', 'fff7bc', 'fee391', 'fec44f', 'fe9929', 'ec7014', 'cc4c02', '993404', '662506'];

// Mosaic band used to find pixels with no data.
var NO_DATA_BAND = 'swir1_median';


// =============================================================================
// 3. FUNCTIONS
// =============================================================================

/**
 * Discards the classification of the excluded years (all classes) and of the
 * excluded classes (all years). Discarded pixels become gaps.
 */
function applyExclusion(image, exclusion) {
  exclusion.years.forEach(function (year) {
    var emptyBand = ee.Image(0).selfMask().byte().rename('classification_' + year);
    image = image.addBands(emptyBand, null, true);
  });

  exclusion.classes.forEach(function (classId) {
    image = image.updateMask(image.unmask().neq(classId));   // band by band
  });

  return image;
}

/**
 * Returns an image with exactly the bands `bandNames`, in that order. Bands
 * missing from `image` are added with class 27.
 */
function fillMissingBands(image, bandNames) {
  var existingBands = image.bandNames();
  var missingBands = ee.List(bandNames).removeAll(existingBands);

  print('Years without classification (filled with ' + OTHER + ')', missingBands);

  return ee.Image.cat(bandNames.map(function (band) {
    return ee.Image(ee.Algorithms.If(
      existingBands.contains(band),
      image.select([band]).byte(),
      ee.Image(OTHER).byte().rename([band])
    ));
  }));
}

/**
 * Returns 1 where the mosaic of the year has no data, 0 elsewhere.
 * If there is no mosaic for the year, every pixel is 1.
 */
function getNoDataMask(year, mosaics, region) {
  var yearMosaic = mosaics.filter(ee.Filter.eq('year', year)).mosaic();

  var noData = ee.Image(ee.Algorithms.If(
    yearMosaic.bandNames().size().gt(0),
    yearMosaic.select(NO_DATA_BAND).mask().not(),
    ee.Image(1)
  ));

  return noData.rename('mask_' + year).clip(region);
}

/**
 * Gap fill in two passes: backward (tn -> t0), then forward (t0 -> tn).
 */
function applyGapFill(image, bandNames) {
  bandNames = ee.List(bandNames);

  // Backward: each gap takes the (already filled) value of the next year.
  // Bands are added in reverse order: the last band is the most recent one filled.
  var reversed = bandNames.reverse();
  var backward = ee.Image(reversed.slice(1).iterate(function (bandName, previous) {
    previous = ee.Image(previous);
    var nextYear = previous.select(previous.bandNames().length().subtract(1));
    return previous.addBands(image.select(ee.String(bandName)).unmask(nextYear));
  }, image.select([reversed.get(0)])));

  // Forward: remaining gaps take the value of the previous year.
  // Bands are prepended: the first band is the most recent one filled.
  var forward = ee.Image(bandNames.slice(1).iterate(function (bandName, previous) {
    previous = ee.Image(previous);
    var previousYear = previous.select([0]);
    return backward.select(ee.String(bandName)).unmask(previousYear).addBands(previous);
  }, backward.select([bandNames.get(0)])));

  return forward.select(bandNames);
}


// =============================================================================
// 4. INPUTS
// =============================================================================

var region = ee.FeatureCollection(paths.pathRegClassInfraBufAct)
  .filter(ee.Filter.eq('id_regionC', PARAMS.regionId));

var regionMask = region
  .map(function (f) { return f.set('version', 1); })
  .reduceToImage(['version'], ee.Reducer.first());

var mosaics = ee.ImageCollection(paths.mosaicRaisgAct)
  .merge(ee.ImageCollection(paths.mosaicPacificoAct))
  .filter(ee.Filter.eq('country', PARAMS.country))
  .filterBounds(region);

var years = [];
for (var y = PARAMS.years.first; y <= PARAMS.years.last; y++) {
  years.push(y);
}
var bandNames = years.map(function (year) { return 'classification_' + year; });

var INPUT_FOLDERS = {
  'classification': paths.pathClassificationInfraAct,
  'classification-ft': paths.pathClassificationInfraActFilter
};

// Image collection of the folder (path without the trailing '/').
var input = ee.ImageCollection(INPUT_FOLDERS[PARAMS.inputCollection].slice(0, -1))
  .filter(ee.Filter.eq('regions', PARAMS.regionId.toString()))
  .filter(ee.Filter.eq('version', PARAMS.inputVersion))
  .filter(ee.Filter.eq('step', 'stack multiband'))
  .mosaic();

print('Input image', input);


// =============================================================================
// 5. GAP FILL
// =============================================================================

// Classified area: pixels with a class in at least one year.
var classifiedArea = input.reduce(ee.Reducer.max()).gt(0).selfMask().rename('mask');

// Inside the classified area, empty values become 27.
var classification = input.unmask(OTHER).updateMask(classifiedArea);

classification = applyExclusion(classification, PARAMS.exclusion);

classification = fillMissingBands(classification, bandNames).updateMask(classifiedArea);

// No mosaic data -> gap.
var noDataMasks = ee.Image.cat(years.map(function (year) {
  return getNoDataMask(year, mosaics, region);
})).updateMask(classifiedArea);

classification = classification.updateMask(noDataMasks.not());

var gapfilled = applyGapFill(classification, bandNames)
  .set({
    step: 'gapfill',
    region: PARAMS.regionId,
    version: PARAMS.outputVersion,
    country: PARAMS.country
  });

// Metadata: year of each valid pixel, filled the same way as the classes.
var pixelYears = ee.Image.constant(years).rename(bandNames).updateMask(classification);

var metadata = applyGapFill(pixelYears, bandNames)
  .toInt16()
  .set({
    step: 'gapfill metadata',
    region: PARAMS.regionId,
    version: PARAMS.outputVersion,
    country: PARAMS.country
  });

print('Output image', gapfilled);


// =============================================================================
// 6. MAP
// =============================================================================

Map.addLayer(region.style({ fillColor: 'FF000000', color: 'FF0000' }), {}, 'Region ' + PARAMS.regionId, false);

PARAMS.yearsPreview.forEach(function (year) {
  // Whole image with the year in `bands`: the Inspector shows every year.
  var vis = { bands: 'classification_' + year, min: 0, max: palette.length - 1, palette: palette };
  Map.addLayer(mosaics.filter(ee.Filter.eq('year', year)), MOSAIC_VIS, 'Mosaic ' + year, false);
  Map.addLayer(classification, vis, 'Original ' + year, false);
  Map.addLayer(noDataMasks.select('mask_' + year).selfMask(), NO_DATA_VIS, 'No mosaic data ' + year, false);
  Map.addLayer(gapfilled, vis, 'Gap fill ' + year, false);
  Map.addLayer(metadata, { bands: 'classification_' + year, min: PARAMS.years.first, max: PARAMS.years.last, palette: METADATA_PALETTE },
    'Gap fill metadata ' + year, false);
});


// =============================================================================
// 7. EXPORT
// =============================================================================

var fileName = PARAMS.country + '-' + PARAMS.regionId + '-' + PARAMS.outputVersion;

[
  { name: fileName, image: gapfilled.byte() },
  { name: fileName + '-metadata', image: metadata }
].forEach(function (output) {
  var assetId = paths.pathClassificationInfraActFilter + output.name;   // path ends with '/'

  if (PARAMS.overwrite) {
    try {
      ee.data.deleteAsset(assetId);
    } catch (error) {
      print('Nothing to delete: ' + assetId);
    }
  }

  Export.image.toAsset({
    image: output.image.reproject('EPSG:4326', null, 30),
    description: output.name,
    assetId: assetId,
    scale: 30,
    pyramidingPolicy: { '.default': 'mode' },
    maxPixels: 1e13,
    region: region.geometry().bounds()
  });
});
