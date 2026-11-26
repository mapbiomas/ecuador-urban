/**
 * @name
 *      P07-frequency-filter.js
 *
 * @description
 *      Urban infrastructure cross-cutting theme - MapBiomas Ecuador Collection 4.
 *      Step 7: frequency filter, applied to the output of the temporal filter (P06).
 *
 *      Urban areas rarely go back to non-urban. For pixels classified as urban
 *      (24) in more than `minUrbanFrequency` % of the years:
 *        1. Every year becomes 24 (frequency filter).
 *        2. The first years keep their original class while it does not change
 *           (the run of years with the class of the first year).
 *      Result: in those pixels, every year from the first urban year onward
 *      becomes 24. Other pixels are not changed.
 *
 *      Example of one pixel, 24 in more than 50 % of the years:
 *          input:   27 27 24 27 24 24 27 24 24 24
 *          step 1:  24 24 24 24 24 24 24 24 24 24
 *          output:  27 27 24 24 24 24 24 24 24 24
 *
 * @usage
 *      1. Set PARAMS (region, years, versions, threshold).
 *      2. Run and compare "Original <year>" and "Frequency filter <year>"
 *         over the mosaics, and the area charts in the console.
 *      3. Start the export task from the Tasks tab.
 *
 * @inputs
 *      <paths.pathClassificationInfraActFilter><COUNTRY>-<regionId>-<inputVersion>  (P06)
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

  inputVersion: 995,                // P06 temporal filter (outputVersion of P06)
  outputVersion: 994,               // same folder as P06: use a different version

  // Pixels classified as urban in MORE than this % of the years are filtered.
  minUrbanFrequency: 50,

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
var URBAN = 24;

var YEARS = [];
for (var y = PARAMS.years.first; y <= PARAMS.years.last; y++) { YEARS.push(y); }

var BAND_NAMES = YEARS.map(function (year) { return PREFIX + '_' + year; });

var MOSAIC_VIS = { bands: ['swir1_median', 'nir_median', 'red_median'], gain: [0.085, 0.05, 0.25] };


// =============================================================================
// 3. FUNCTIONS
// =============================================================================

/**
 * Percentage of years classified as urban, per pixel:
 * 100 * ((b(0) + b(1) + ... + b(n-1)) / n), with b(i) = 1 where year i is urban.
 */
function urbanFrequency(image) {
  var sum = BAND_NAMES.map(function (name, i) { return 'b(' + i + ')'; }).join('+');
  return image.eq(URBAN).expression('100*((' + sum + '+0)/' + BAND_NAMES.length + ')');
}

/**
 * Step 1: every year becomes 24 where the urban frequency is above the threshold.
 */
function frequencyFilter(image, minFrequency) {
  return image.where(urbanFrequency(image).gt(minFrequency), URBAN);
}

/**
 * Class of the first year, in the years where the pixel has kept that class
 * since the first year (masked from the first change onward).
 */
function firstYearRun(image) {
  var first = image.select(BAND_NAMES[0]);
  var unchanged = ee.Image(1);
  return ee.Image.cat(BAND_NAMES.map(function (name) {
    unchanged = unchanged.and(image.select(name).eq(first));
    return first.updateMask(unchanged).rename(name);
  }));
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

// Step 1, then step 2: the first years keep their original class.
var filtered = frequencyFilter(input, PARAMS.minUrbanFrequency)
  .blend(firstYearRun(input))
  .updateMask(regionMask)
  .set({
    step: 'frequency filter last year urban',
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
Map.addLayer(urbanFrequency(input), { min: 0, max: 100, palette: ['ffffff', 'd4271e'] }, 'Urban frequency (%)', false);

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
