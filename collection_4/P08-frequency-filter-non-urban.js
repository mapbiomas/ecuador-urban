/**
 * @name
 *      P08-frequency-filter-non-urban.js
 *
 * @description
 *      Urban infrastructure cross-cutting theme - MapBiomas Ecuador Collection 4.
 *      Step 8: frequency filter for non-urban pixels, applied to the output of
 *      the urban frequency filter (P07).
 *
 *      Removes urban detections that do not last until the end of the series.
 *      For pixels classified as non-urban (27) in more than
 *      `minNonUrbanFrequency` % of the years:
 *        1. Every year becomes 27 (frequency filter).
 *        2. The last years keep their original class while it does not change
 *           (the run of years with the class of the last year), if that run
 *           lasts at least `minFinalRunYears` years.
 *      Result: in those pixels, only the final urban run (if any) is kept;
 *      every earlier year becomes 27. Other pixels are not changed.
 *
 *      Example of one pixel, 27 in more than 50 % of the years:
 *          input:   27 24 27 27 27 24 27 27 24 24
 *          step 1:  27 27 27 27 27 27 27 27 27 27
 *          output:  27 27 27 27 27 27 27 27 24 24
 *
 * @usage
 *      1. Set PARAMS (region, years, versions, thresholds).
 *      2. Run and compare "Original <year>" and "Frequency filter <year>"
 *         over the mosaics, and the area charts in the console.
 *      3. Start the export task from the Tasks tab.
 *
 * @inputs
 *      <paths.pathClassificationInfraActFilter><COUNTRY>-<regionId>-<inputVersion>  (P07)
 *
 * @outputs
 *      <paths.pathClassificationInfraActFilter><COUNTRY>-<regionId>-<outputVersion>
 *      bands 'classification_<year>': 24 = urban, 27 = non-urban.
 *
 * @author
 *      MapBiomas Ecuador team (EcoCiencia); modified by Fabricio Garcés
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
  regionId: 40101,                  // Infrastructure classification region (field 'id_regionC')

  // First and last year of the series (must match the bands of the input).
  years: { first: 1985, last: 2025 },

  yearsPreview: [1986, 1988, 1996, 2015, 2023, 2024],

  inputVersion: 994,                // P07 urban frequency filter (outputVersion of P07)
  outputVersion: 993,               // same folder as P07: use a different version

  // Pixels classified as non-urban in MORE than this % of the years are filtered.
  minNonUrbanFrequency: 50,

  // The final run of years (class of the last year) keeps its original class
  // only if it lasts at least this number of years. 1: always kept (e.g. urban
  // only in the last year); 2: a class that appears only in the last year
  // becomes 27.
  minFinalRunYears: 1,

  // Area charts (ha) in the console: input, filtered and previous collection.
  charts: {
    show: true,
    classes: [24]
  },

  // *** CAUTION *** true deletes the existing asset with the same name before exporting.
  overwrite: false
};


// =============================================================================
// 2. MODULES, ASSETS AND CONSTANTS
// =============================================================================

var paths = require('users/mapbiomasecuador/LULC:COLECCION4/05-modules/CollectionDirectories.js').paths;
var palette = require('users/mapbiomasecuador/LULC:MODULES/Palettes.js').get('EcuadorCol4');

// General map of Collection 3, used only in the charts.
var PREVIOUS_COLLECTION_ASSET = 'projects/mapbiomas-ecuador/assets/MAPBIOMAS-LULC/COLLECTION3/INTEGRATION/ECUADOR-3';
var PREVIOUS_COLLECTION_YEARS = { first: 1985, last: 2024 };

var PREFIX = 'classification';
var NON_URBAN = 27;

var YEARS = [];
for (var y = PARAMS.years.first; y <= PARAMS.years.last; y++) { YEARS.push(y); }

var BAND_NAMES = YEARS.map(function (year) { return PREFIX + '_' + year; });

var MOSAIC_VIS = { bands: ['swir1_median', 'nir_median', 'red_median'], gain: [0.085, 0.05, 0.25] };


// =============================================================================
// 3. FUNCTIONS
// =============================================================================

/**
 * Percentage of years classified as non-urban, per pixel:
 * 100 * ((b(0) + b(1) + ... + b(n-1)) / n), with b(i) = 1 where year i is non-urban.
 */
function nonUrbanFrequency(image) {
  var sum = BAND_NAMES.map(function (name, i) { return 'b(' + i + ')'; }).join('+');
  return image.eq(NON_URBAN).expression('100*((' + sum + '+0)/' + BAND_NAMES.length + ')');
}

/**
 * Step 1: every year becomes 27 where the non-urban frequency is above the threshold.
 */
function frequencyFilter(image, minFrequency) {
  return image.where(nonUrbanFrequency(image).gt(minFrequency), NON_URBAN);
}

/**
 * Class of the last year, in the final years where the pixel keeps that
 * class until the end (masked before the last change). Masked everywhere if
 * the final run is shorter than `minYears`.
 */
function lastYearRun(image, minYears) {
  var n = BAND_NAMES.length;
  var last = image.select(BAND_NAMES[n - 1]);

  var longEnough = ee.Image(1);
  BAND_NAMES.slice(n - minYears).forEach(function (name) {
    longEnough = longEnough.and(image.select(name).eq(last));
  });

  // From the last year backward.
  var unchanged = ee.Image(1);
  var run = BAND_NAMES.slice().reverse().map(function (name) {
    unchanged = unchanged.and(image.select(name).eq(last));
    return last.updateMask(unchanged.and(longEnough)).rename(name);
  });

  return ee.Image.cat(run.reverse());
}

/**
 * Line chart of the area (ha) of one class per year, at 250 m
 * (one 250 m pixel = 6.25 ha). Reference only: values are approximate.
 */
function areaChart(image, classId, region, xLabels, title) {
  return ui.Chart.image.regions({
    image: image.eq(classId).multiply(6.25).selfMask(),
    regions: region.geometry().bounds(),
    reducer: ee.Reducer.sum(),
    scale: 250,
    seriesProperty: 'system:id',
    xLabels: xLabels
  })
    .setChartType('LineChart')
    .setOptions({
      title: 'Class ' + classId + ' - ' + title + ' (250 m)',
      hAxis: { title: 'Year', titleTextStyle: { italic: false, bold: true } },
      vAxis: { title: 'Area (ha)', titleTextStyle: { italic: false, bold: true } },
      colors: ['#' + palette[classId]],
      lineSize: 2
    });
}


/**
 * Returns an image with exactly the bands of `years`, in that order. Bands
 * missing from `image` are added with class 27.
 */
function fillMissingBands(image, years) {
  var existingBands = image.bandNames();
  return ee.Image.cat(bandNames(years).map(function (name) {
    return ee.Image(ee.Algorithms.If(
      existingBands.contains(name),
      image.select([name]).byte(),
      ee.Image(OTHER).byte().rename([name])
    ));
  }));
}

/**
 * Keeps the input value in the excluded years (all classes) and in the
 * pixels of the excluded classes (every year).
 */
function applyExclusion(filtered, input, exclusion) {
  if (exclusion.classes.length > 0) {
    // Band by band: pixels of an excluded class in the input keep the input value.
    var ones = exclusion.classes.map(function () { return 1; });
    var excluded = ee.Image.cat(bandNames(YEARS).map(function (name) {
      return input.select(name).remap(exclusion.classes, ones, 0);
    }));
    filtered = filtered.where(excluded, input);
  }

  if (exclusion.years.length > 0) {
    filtered = filtered.addBands(input.select(bandNames(exclusion.years)), null, true);
  }

  return filtered;
}

/**
 * Line chart of the area (ha) of one class per year, at 250 m
 * (one 250 m pixel = 6.25 ha). Reference only: values are approximate.
 */
function areaChart(image, classId, region, xLabels, title) {
  return ui.Chart.image.regions({
    image: image.eq(classId).multiply(6.25).selfMask(),
    regions: region.geometry().bounds(),
    reducer: ee.Reducer.sum(),
    scale: 250,
    seriesProperty: 'system:id',
    xLabels: xLabels
  })
    .setChartType('LineChart')
    .setOptions({
      title: 'Class ' + classId + ' - ' + title + ' (250 m)',
      hAxis: { title: 'Year', titleTextStyle: { italic: false, bold: true } },
      vAxis: { title: 'Area (ha)', titleTextStyle: { italic: false, bold: true } },
      colors: ['#' + palette[classId]],
      lineSize: 2
    });
}



// =============================================================================
// 4. FREQUENCY FILTER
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

var input = ee.Image(paths.pathClassificationInfraActFilter + PARAMS.country + '-' + PARAMS.regionId + '-' + PARAMS.inputVersion)
  .select(BAND_NAMES)
  .updateMask(regionMask);

print('Input image', input);

// Step 1, then step 2: the final run keeps its original class.
var filtered = frequencyFilter(input, PARAMS.minNonUrbanFrequency)
  .blend(lastYearRun(input, PARAMS.minFinalRunYears))
  .updateMask(regionMask)
  .set({
    step: 'frequency filter first year not urban',
    theme: 'Infrastructure',
    region: PARAMS.regionId,
    version: PARAMS.outputVersion,
    country: PARAMS.country
  });

print('Output image', filtered);


// =============================================================================
// 5. MAP
// =============================================================================

Map.addLayer(region.style({ fillColor: 'FF000000', color: 'FF0000' }), {}, 'Region ' + PARAMS.regionId, false);
Map.addLayer(nonUrbanFrequency(input), { min: 0, max: 100, palette: ['ffffff', '7a7a7a'] }, 'Non-urban frequency (%)', false);

PARAMS.yearsPreview.forEach(function (year) {
  var bandName = PREFIX + '_' + year;
  Map.addLayer(mosaics.filter(ee.Filter.eq('year', year)), MOSAIC_VIS, 'Mosaic ' + year, false);
  // Whole image with the year in `bands`: the Inspector shows every year.
  var vis = { bands: bandName, min: 0, max: palette.length - 1, palette: palette };
  Map.addLayer(input, vis, 'Original ' + year, false);
  Map.addLayer(filtered, vis, 'Frequency filter ' + year, false);
});


// =============================================================================
// 6. CHARTS
// =============================================================================

if (PARAMS.charts.show) {
  var previousCollection = ee.Image(PREVIOUS_COLLECTION_ASSET);

  var previousYears = [];
  for (var py = PREVIOUS_COLLECTION_YEARS.first; py <= PREVIOUS_COLLECTION_YEARS.last; py++) {
    previousYears.push(py);
  }

  print('Note: the charts are a reference only. Classifications are resampled ' +
        'from 30 m to 250 m to compute them, so use them with caution.');

  PARAMS.charts.classes.forEach(function (classId) {
    print(areaChart(input, classId, region, YEARS, 'Original'));
    print(areaChart(filtered, classId, region, YEARS, 'Frequency filter'));
    print(areaChart(previousCollection, classId, region, previousYears, 'Collection 3 (general map)'));
  });
}


// =============================================================================
// 7. EXPORT
// =============================================================================

var fileName = PARAMS.country + '-' + PARAMS.regionId + '-' + PARAMS.outputVersion;
var assetId = paths.pathClassificationInfraActFilter + fileName;   // path ends with '/'

if (PARAMS.overwrite) {
  try {
    ee.data.deleteAsset(assetId);
  } catch (error) {
    print('Nothing to delete: ' + assetId);
  }
}

Export.image.toAsset({
  image: filtered.byte().reproject('EPSG:4326', null, 30),
  description: fileName,
  assetId: assetId,
  scale: 30,
  pyramidingPolicy: { '.default': 'mode' },
  maxPixels: 1e13,
  region: region.geometry().bounds()
});
