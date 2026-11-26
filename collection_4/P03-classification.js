/**
 * @name
 *      P03-classification.js
 *
 * @description
 *      Urban infrastructure cross-cutting theme - MapBiomas Ecuador Collection 4.
 *      Step 3: Random Forest classification of urban (24) vs. non-urban (27),
 *      year by year, for one classification region and one period.
 *
 *      For each year:
 *        1. Builds the median mosaic of the year (Landsat 4, 5, 7 and 8;
 *           Landsat 9 is not used in this theme) with terrain bands and the
 *           NUACI urban index, and keeps the bands of FEATURE_SPACE.
 *        2. Takes the training samples of the year (P02), optionally adds
 *           samples of other regions and samples drawn inside polygons.
 *        3. Trains a Random Forest (years with less than two classes in the
 *           samples are left empty) and classifies the mosaic. Every class
 *           other than 24 becomes 27.
 *        4. Optionally keeps urban only where its probability is at least
 *           `probabilityMap.threshold`.
 *        5. Water (JRC Global Surface Water) becomes 27; pixels outside the
 *           classification area are masked.
 *        6. Exports one image per year.
 *
 * @usage
 *      1. Set PARAMS: region, period, years, versions and options.
 *      2. (Optional) Draw polygons in the Code Editor and list them in PARAMS.
 *      3. Run, review the classification and probability layers and start
 *         the export tasks.
 *
 * @inputs
 *      - Samples (P02): <paths.pathSamplesInfraAct>urban-<regionId>-<COUNTRY>-<period>-<samplesVersion>
 *      - Classification area: <ROI_PATH>URBANA-REF-ACCUM-<COUNTRY>-<regionId>[-<period>]-<roi.version>  (P01)
 *      - Annual mosaics (LULC step 1), terrain data, reference layers (NUACI)
 *
 * @outputs
 *      <paths.pathClassificationInfraPreAct>URBAN-<regionId>-<year>-<outputVersion>
 *      band 'classification_<year>': 24 = urban, 27 = non-urban.
 *
 * @author
 *      MapBiomas Ecuador team (EcoCiencia); modified by Fabricio Garcés (2025-04-22)
 *
 * @version
 *      1.0.0 (2025-01-28)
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

  // true for the Galápagos regions (as in P02): slppost and shade_mask2 are
  // not computed for the islands and the Galápagos reference layers are used.
  galapagos: false,

  // Period: p1 1985-1990, p2 1991-2000, p3 2001-2008, p4 2009-2025.
  period: 'p1',

  yearsExport: [1986, 1987],

  // Classification area (ROI) exported by P01, the same one used in P02:
  // <ROI_PATH>URBANA-REF-ACCUM-<COUNTRY>-<regionId>[-<period>]-<version>
  roi: {
    withPeriod: false,              // true if P01 added the period to the name (P01 period.use)
    version: 999                    // P01 version
  },

  samplesVersion: 999,              // P02 (outputVersion of P02)
  outputVersion: '998',

  // Random Forest
  trees: 120,
  variablesPerSplit: 1,

  // Add the samples of other regions: '<regionId>-<period>-<version>'.
  samplesFromRegions: {
    activate: true,
    regions: ['40201-p1-998']
  },

  // Water: pixels with a JRC Global Surface Water occurrence >= this value (%) become 27.
  waterOccurrence: 30,

  // Samples drawn inside polygons, used in every year: polygon i gets
  // points[i] samples of class classes[i]. Example:
  //   polygons: [samples_24_1986], classes: [24], points: [50]
  additionalSamples: {
    polygons: [],
    classes: [],
    points: []
  },

  // Samples taken from every pixel of polygons, only in the years between
  // their properties 't0' and 't1' (class in property 'reference').
  // Example: [Muestras_27_2022]
  additionalSamplesYears: [],

  // Edit the classification area. Features need the property 'value' = 1.
  classificationArea: {
    inclusion: [],                  // e.g. [inclusion]
    exclusion: []                   // e.g. [exclusion]
  },

  // Probability of urban: urban is kept only where it is >= threshold.
  probabilityMap: {
    activate: true,
    classes: ['24', '27'],          // classes of the samples, in ascending order
    addToMap: true,
    threshold: 0.75
  },

  showSamples: true,

  // *** CAUTION *** true deletes the existing assets with the same names before exporting.
  overwrite: false
};


// =============================================================================
// 2. MODULES, ASSETS AND CONSTANTS
// =============================================================================

var paths = require('users/mapbiomasecuador/LULC:COLECCION4/05-modules/CollectionDirectories.js').paths;
var palette = require('users/mapbiomasecuador/LULC:MODULES/Palettes.js').get('EcuadorCol4');

var GALAPAGOS_REFERENCES = 'projects/mapbiomas-ecuador/assets/MAPBIOMAS-LULC/COLECCION2/MUESTRAS/TRANSVERSALES/URBANA/STEP1_REGIONS/URBANA-REF-ACCUM-Galapagos-1';
// Folder of the classification areas (ROI) exported by P01.
var ROI_PATH = 'projects/mapbiomas-ecuador/assets/MAPBIOMAS-LULC/COLLECTION4/CROSS_CUTTING_THEMES/INFRAESTRUCTURE/STEP01-REGIONS/';

var URBAN = 24;
var NOT_URBAN = 27;

// Sensors used in the mosaic of each year (Landsat 9 is not used in this theme).
var SATELLITES = ['l4', 'l5', 'l7', 'lx', 'l8'];

// Bands used by the classifier.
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

var CLASS_VIS = { min: 0, max: palette.length - 1, palette: palette };
var MOSAIC_VIS = { bands: ['swir1_median', 'nir_median', 'red_median'], gain: [0.08, 0.06, 0.2] };
var MOSAIC_VIS_2 = { bands: ['swir2_median', 'swir1_median', 'red_median'], gain: [0.1, 0.06, 0.1] };
var PROBABILITY_PALETTE = ['606060', '29ff7f', '6638c0', 'ff0000'];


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
 * Adds the NUACI urban index (band 'nuaci_median2', 0-255) computed from
 * NDVI, NDWI and NDBI, only where the reference layers show urban
 * (sum >= threshold); 1 elsewhere. Same as P02.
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

/**
 * Samples drawn inside polygons: polygon i gets points[i] samples of class classes[i].
 */
function samplePolygons(mosaic, options) {
  return ee.FeatureCollection(options.polygons.map(function (polygon, i) {
    return mosaic.sample({
      numPixels: options.points[i],
      region: polygon,
      scale: 30,
      projection: 'EPSG:4326',
      seed: 1,
      geometries: true,
      tileScale: 16
    }).map(function (feature) { return feature.set('reference', options.classes[i]); });
  })).flatten();
}

/**
 * Random Forest classification. Returns an empty image when there are no
 * samples, no bands or a single class. Every class other than 24 becomes 27.
 * With the probability map, urban is kept only where its probability is
 * >= threshold.
 */
function classify(mosaic, samples, year) {
  var bands = mosaic.bandNames();
  var nBands = bands.size();
  var nSamples = samples.size();
  var nClasses = ee.List(samples.aggregate_array('reference')).distinct().size();

  var canClassify = nSamples.gt(0).and(nBands.gt(0)).and(nClasses.gt(1));

  var classifier = ee.Classifier.smileRandomForest({
    numberOfTrees: PARAMS.trees,
    variablesPerSplit: PARAMS.variablesPerSplit
  });

  var trained = ee.Classifier(ee.Algorithms.If(canClassify, classifier.train(samples, 'reference', bands), null));

  var classified = ee.Image(ee.Algorithms.If(
    canClassify,
    mosaic.classify(trained),
    ee.Image().rename('classification')
  )).toByte();

  classified = classified
    .where(classified.neq(URBAN), NOT_URBAN)
    .where(classified.eq(URBAN), URBAN);

  if (PARAMS.probabilityMap.activate) {
    var classNames = PARAMS.probabilityMap.classes.map(function (c) { return 'Id_' + c; });

    var probability = mosaic
      .classify(trained.setOutputMode('MULTIPROBABILITY'))
      .arrayFlatten([classNames])
      .select('Id_' + URBAN);

    if (PARAMS.probabilityMap.addToMap) {
      Map.addLayer(probability, { min: 0, max: 1, palette: PROBABILITY_PALETTE }, 'Probability of urban ' + year, false);
    }

    classified = classified.multiply(0).add(NOT_URBAN)
      .blend(classified.mask(probability.gte(PARAMS.probabilityMap.threshold)));
  }

  return classified;
}

/**
 * Legend of the probability layers.
 */
function addProbabilityLegend() {
  var colorBar = ui.Thumbnail({
    image: ee.Image.pixelLonLat().select(0),
    params: { bbox: [0, 0, 1, 0.1], dimensions: '100x8', format: 'png', min: 0, max: 1, palette: PROBABILITY_PALETTE },
    style: { stretch: 'horizontal', margin: '0px 10px', maxHeight: '150px', width: '400px' }
  });

  var labels = ui.Panel({
    widgets: [
      ui.Label('0', { margin: '10px 5px', fontSize: '15px' }),
      ui.Label('50', { margin: '6px 8px', textAlign: 'center', stretch: 'horizontal', fontSize: '15px' }),
      ui.Label('100', { margin: '6px 8px', fontSize: '15px' })
    ],
    layout: ui.Panel.Layout.flow('horizontal')
  });

  var title = ui.Label({ value: 'Probability of urban (%)', style: { fontWeight: 'bold', margin: '6px 8px', fontSize: '15px' } });

  Map.add(ui.Panel([title, colorBar, labels], null, { position: 'bottom-right' }));
}


// =============================================================================
// 4. INPUTS
// =============================================================================

var region = ee.FeatureCollection(paths.pathRegClassInfraAct)
  .filter(ee.Filter.eq('id_regionC', PARAMS.regionId));

var regionMask = region
  .map(function (f) { return f.set('version', 1); })
  .reduceToImage(['version'], ee.Reducer.first());

var mosaics = ee.ImageCollection(paths.mosaicRaisgAct)
  .merge(ee.ImageCollection(paths.mosaicPacificoAct))
  .filter(ee.Filter.eq('country', PARAMS.country))
  .filter(ee.Filter.inList('satellite', SATELLITES))
  .filterBounds(region);

var featureSpace = FEATURE_SPACE;
var references = ee.Image(paths.pathUrbanaAllRefV2);

if (PARAMS.galapagos) {
  references = ee.Image(GALAPAGOS_REFERENCES);
  featureSpace = FEATURE_SPACE.filter(function (band) { return NOT_IN_GALAPAGOS.indexOf(band) === -1; });
}

// Classification area
var roiName = 'URBANA-REF-ACCUM-' + PARAMS.country + '-' + PARAMS.regionId +
  (PARAMS.roi.withPeriod ? '-' + PARAMS.period : '') + '-' + PARAMS.roi.version;
var classArea = ee.Image(ROI_PATH + roiName).updateMask(regionMask);

classArea = includeExclude(classArea,
  mergeAll(PARAMS.classificationArea.inclusion),
  mergeAll(PARAMS.classificationArea.exclusion));

// Samples of the region (all years) and, optionally, of other regions.
var trainingSamples = ee.FeatureCollection(paths.pathSamplesInfraAct +
  'urban-' + PARAMS.regionId + '-' + PARAMS.country + '-' + PARAMS.period + '-' + PARAMS.samplesVersion);

if (PARAMS.samplesFromRegions.activate) {
  PARAMS.samplesFromRegions.regions.forEach(function (item) {
    var parts = item.split('-');   // regionId, period, version
    trainingSamples = trainingSamples.merge(ee.FeatureCollection(paths.pathSamplesInfraAct +
      'urban-' + parts[0] + '-' + PARAMS.country + '-' + parts[1] + '-' + parts[2]));
  });
}

print('Years with samples', trainingSamples.aggregate_array('year').distinct());

var samplesYears = mergeAll(PARAMS.additionalSamplesYears);

// Terrain
var dem = ee.Image('JAXA/ALOS/AW3D30_V1_1').select('AVE');
var slope = ee.Terrain.slope(dem).rename('slope');
var slppost = ee.Image('projects/mapbiomas-raisg/MOSAICOS/slppost2_30_v3').rename('slppost');
var shadeMask = ee.Image('projects/mapbiomas-raisg/MOSAICOS/shademask2_v3').rename('shade_mask2');

// Water
var water = ee.Image('JRC/GSW1_2/GlobalSurfaceWater')
  .select('occurrence')
  .gte(PARAMS.waterOccurrence)
  .selfMask();


// =============================================================================
// 5. CLASSIFICATION
// =============================================================================

Map.addLayer(region.style({ color: 'ED02FC', fillColor: '80004000' }), {}, 'Region ' + PARAMS.regionId, false);
Map.addLayer(water, { palette: ['0000ff'] }, 'Water', false);

PARAMS.yearsExport.forEach(function (year) {
  var bandName = 'classification_' + year;

  var yearMosaic = mosaics
    .filter(ee.Filter.eq('year', year))
    .median()
    .addBands(dem.rename('elevation'))
    .addBands(slope)
    .addBands(slppost)
    .addBands(shadeMask)
    .updateMask(regionMask);

  yearMosaic = addNuaci(yearMosaic, references, 1);

  var featureImage = yearMosaic.select(featureSpace);

  Map.addLayer(yearMosaic, MOSAIC_VIS_2, 'Mosaic (swir2, swir1, red) ' + year, false);
  Map.addLayer(yearMosaic, MOSAIC_VIS, 'Mosaic ' + year, false);

  // Samples of the year
  var yearSamples = trainingSamples
    .filter(ee.Filter.eq('year', year))
    .map(function (feature) {
      return feature.select(feature.propertyNames().remove('year'));
    });

  if (PARAMS.additionalSamples.polygons.length > 0) {
    yearSamples = yearSamples.merge(samplePolygons(yearMosaic, PARAMS.additionalSamples));
  }

  if (PARAMS.additionalSamplesYears.length > 0) {
    var polygonsYear = samplesYears
      .filterBounds(region)
      .filter(ee.Filter.and(ee.Filter.lte('t0', year), ee.Filter.gte('t1', year)));

    var pixelSamples = featureImage.sampleRegions({
      collection: polygonsYear,
      properties: ['reference'],
      scale: 30,
      tileScale: 4,
      geometries: true
    });

    print('Samples from polygons ' + year, pixelSamples.size());
    yearSamples = yearSamples.merge(pixelSamples);
  }

  if (PARAMS.showSamples) {
    var styledSamples = yearSamples.map(function (feature) {
      var reference = feature.getNumber('reference');
      var color = ee.Algorithms.If(reference.eq(URBAN), 'red',
        ee.Algorithms.If(reference.eq(NOT_URBAN), 'purple', 'gray'));
      return feature.set('style', { color: color, pointSize: 2 });
    });
    Map.addLayer(styledSamples.style({ styleProperty: 'style' }), {}, 'Samples ' + year, false);
  }

  var classified = classify(featureImage, yearSamples, year)
    .where(water.eq(1), NOT_URBAN)
    .rename(bandName)
    .updateMask(classArea)
    .byte()
    .set({
      region: PARAMS.regionId,
      country: PARAMS.country,
      metodo: 'Random forest',
      version: PARAMS.outputVersion,
      year: String(year)
    });

  Map.addLayer(classified, CLASS_VIS, 'Classification ' + year, false);

  // Export
  var outputName = 'URBAN-' + PARAMS.regionId + '-' + year + '-' + PARAMS.outputVersion;
  var assetId = paths.pathClassificationInfraPreAct + outputName;   // path ends with '/'

  if (PARAMS.overwrite) {
    try {
      ee.data.deleteAsset(assetId);
    } catch (error) {
      print('Nothing to delete: ' + assetId);
    }
  }

  Export.image.toAsset({
    image: classified.reproject('EPSG:4326', null, 30),
    description: outputName,
    assetId: assetId,
    region: region.geometry(),
    scale: 30,
    maxPixels: 1e13,
    pyramidingPolicy: { '.default': 'mode' }
  });
});

Map.addLayer(classArea, { palette: ['fcff00'] }, 'Classification area', false);

if (PARAMS.probabilityMap.activate && PARAMS.probabilityMap.addToMap) {
  addProbabilityLegend();
}
