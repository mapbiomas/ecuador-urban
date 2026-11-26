
/**
 * @name
 *      P02-sample-points.js
 * 
 * @description
 *      Script that generates training samples for the infrastructure cross-cutting theme in non-RAISG regions
 * 
 * @authors
 *      Mapbiomas Ecuador Team
 *
 * @version
 *      1.0.0
 *
 * @Date
 *      01/27/2025
 *      04/17/2025 Modified by Fabricio Garcés
 * 
 */

var param = {
  country: "ECUADOR",
  regionId: 40201,
  // Used for Pacific regions, classification by periods
  period: {
    use: false,
    period: 'p1',
    //p1: 1985-1990
    //p2: 1991-2000
    //p3: 2001-2008
    //p4: 2009-2023
  },
  // ROI version
  versionInputROI: 999,
  // Years to export
  yearsExport: [ 
      2024
    ],
  samples: [
    500,              // non-Urban 
    1000              // Urban 
  ],
  version_out: 999,  // Version depends on period: urban-40605-ECUADOR-p1-11, urban-40605-ECUADOR-p2-21, etc.
  frequency_ref: 4,   // Stable pixels where at least "n" references indicate Urban
  remapStablePixel: {
    polygons: [to_urban, to_no_urban],  // For REMAP stable pixels: Urban:24, Non-Urban:27, Unobserved:0 
                                        // to_urban: Modifies stableReference layer and adds urban points within stableReference boundary
                                        // to_no_urban: Adds non-urban points within white area of stableReference (stable pixels)
  },
  classificationArea: {     // To include or exclude classification area with Buffer 
    inclusion: inclusion,
    exclusion: exclusion,
    useshp: false,
    shpVersion: '1'
  },
  exportassets: {
    geometries: false    // Exports inclusion and exclusion geometries
  },
  
  addPlanet: false,
  dates: [
    ['January', 2022 + '-01-01', 2022 + '-01-31'],
    ['February', 2022 + '-02-01', 2022 + '-02-28'],
    ['March', 2022 + '-03-01', 2022 + '-03-31'],
    ['July', 2022 + '-07-01', 2022 + '-07-31'],
    ['December', 2022 + '-12-01', 2022 + '-12-31'],
    ['December', 2021 + '-12-01', 2021 + '-12-31'],
  ],
  dirPath: require('users/mapbiomasecuador/LULC:COLECCION3/05-modules/CollectionDirectories.js').paths
};

var years = param.yearsExport;

// Feature space bands
var featureSpace = [
  "blue_median",
  "green_median",
  "red_median",
  "red_wet",
  "nir_median",
  "nir_wet",
  "swir1_median",
  "swir2_median",
  "ndvi_median",
  "ndvi_wet",
  "wefi_wet",
  "gcvi_wet",
  "sefi_median",
  "soil_median",
  "snow_median",
  "evi2_median",
  "ndwi_mcfeeters_median",
  "mndwi_median",
  "slope",
  "slppost",
  "elevation",
  "shade_mask2",
  "nuaci_median2"      // Normalized Urban Areas Composite Index, calculated in this script
];

var SampleUrban = function(param) {

/**
 * Input data
 * Assets paths, years and other necessary input data
 */
this.inputs = {
  mosaics: [
            param.dirPath.mosaicPacificoAct,
            param.dirPath.mosaicRaisgAct
          ],
  _regions: param.dirPath.pathRegClassInfraBufAct,
  _samples: param.dirPath.pathSamplesInfraAct,
  _clasificacionArea: param.dirPath.pathReferenceAreaUrban,
  shpIncluExclu: '',
  references: {
      coleccionAnt: param.dirPath.integratationEcuColAnt,
      urbana_all_ref: param.dirPath.pathUrbanaAllRefV1,
      peru: '',
      colombia: '',
      ecuador: '',
      bolivia: '',
      guyanas: '',
      venezuela: '',
  },
  palette: require('users/mapbiomas/modules:Palettes.js').get('classification2')
};


/**
 * Initialize the app
 */
this.init = function(param) {
  var _this = this;
  var assetMosaics = _this.inputs.mosaics;
  var assetclassArea = _this.inputs._clasificacionArea;
  var urbana_all_ref = _this.inputs.references.urbana_all_ref;

  var regionAsset = _this.inputs._regions;
  var samplesAsset = _this.inputs._samples;
  var palette = _this.inputs.palette;

  var regionId = param.regionId;
  var yearsExport = param.yearsExport;
  var nSamples = param.samples;
  
  // Get classification regions
  var region = _this._getRegion(regionAsset, regionId);
  Map.addLayer(region.vector.style({color: 'FF0000', width: 2, fillColor: 'FF000001'}), {}, 'Classification Region', false);
  
  var regionMask = region.rasterMask;
  var regionLayer = region.vector;
  
  var country = param.country.split(' ').join('-').toUpperCase();
  var version_out = param.version_out;
  
  // Get mosaics
  var mosaics = ee.ImageCollection('projects/mapbiomas-raisg/MOSAICOS/mosaics-2')
              .merge(ee.ImageCollection('projects/mapbiomas-raisg/MOSAICOS/mosaics-pathrow-2'))
              .filterBounds(region.vector);
                      
  var urbana_all_ref_raster = ee.Image(urbana_all_ref);
  
  // Add Planet imagery
  if (param.addPlanet){
    var nicfi = ee.ImageCollection('projects/planet-nicfi/assets/basemaps/americas').filterBounds(regionLayer);
    var visplanet = {"bands":["R","G","B"],"min":350,"max":3000,"gamma":2.25};
    var dates = param.dates;
    dates.forEach(function(date) {
      var basemap = nicfi.filter(ee.Filter.date(date[1], date[2])).first();
      Map.addLayer(basemap.clip(regionLayer), visplanet, 'PLANET ' + date[0] + ' ' + date[1], false);
    });
  }
  
  var classArea, nameRegionPeriod, pathBase;
  if(param.period.use === true){
    pathBase = param.regionId + '-' + param.country + '-' + param.period.period + '-' + version_out;
    assetclassArea = assetclassArea + param.country + '-' + param.regionId + '-' + param.period.period + '-' + param.versionInputROI;
    classArea = ee.Image(assetclassArea).updateMask(regionMask);
    nameRegionPeriod = param.regionId + '-' + param.period.period;
  } else {
    pathBase = param.regionId + '-' + param.country + '-' + version_out;
    assetclassArea = assetclassArea + param.country + '-' + param.regionId + '-' + param.versionInputROI;
    classArea = ee.Image(assetclassArea).updateMask(regionMask);
    nameRegionPeriod = param.regionId;
  }
  
  print('Classification Area', classArea);
  classArea = _this.inclus_exclu(classArea, param.classificationArea.inclusion, param.classificationArea.exclusion);
  
  if(param.classificationArea.useshp){
    var inclusionSHP = ee.FeatureCollection(_this.inputs.shpIncluExclu).filter(ee.Filter.eq('type', 'inclusion'));
    var exclusionSHP = ee.FeatureCollection(_this.inputs.shpIncluExclu).filter(ee.Filter.eq('type', 'exclusion'));
    classArea = _this.inclus_exclu(classArea, inclusionSHP, exclusionSHP);
    Map.addLayer(inclusionSHP, {}, 'Inclusion SHP', false);
    Map.addLayer(exclusionSHP, {}, 'Exclusion SHP', false);
  }
  
  Map.addLayer(classArea, {palette: 'fcff0022', opacity: 0.3}, 'Classification Area ' + nameRegionPeriod, false);
  
  var GeometriesIE = ee.FeatureCollection([param.classificationArea.inclusion, param.classificationArea.exclusion]).flatten();
  print('Inclusion/Exclusion Geometries', GeometriesIE);
    
  Map.addLayer(urbana_all_ref_raster.updateMask(regionMask), {}, 'All Urban References', false);
  
  var urban = urbana_all_ref_raster.gte(param.frequency_ref)
    .rename("reference")
    .updateMask(regionMask);
  Map.addLayer(urban, {}, 'Urban Frequency Reference', false);
  Map.addLayer(urban.updateMask(urban.eq(1)), {}, 'Urban Area', false);
                                            
  var notUrban = ee.Image(0)
    .where(classArea.eq(1), 27)
    .where(urbana_all_ref_raster.gte(1), 0)
    .selfMask();
  Map.addLayer(notUrban, {palette: ['8A2BE8'], opacity: 0.7}, 'Non-Urban Area', false);
  
  var stableReference = ee.Image(0)
    .where(notUrban, 27)
    .where(urban.eq(1), 24)
    .updateMask(regionMask)
    .rename("reference")
    .updateMask(classArea);
  
  var visStablePixels = {"opacity":0.5, "bands":["reference"], "min":23, "max":27, "palette":["000000","ff2b2b","c374ff"]};
  
  // Apply remapping with polygons
  var polygons = param.remapStablePixel.polygons;
  stableReference = _this.remapWithPolygons(stableReference, polygons);
  stableReference = stableReference.updateMask(classArea);
  
  // Generate stratified sample points
  var points = stableReference
    .addBands(ee.Image.pixelLonLat())
    .stratifiedSample({
      numPoints: 0,
      classBand: 'reference',
      region: regionLayer.geometry().bounds(),
      scale: 30,
      seed: 1,
      geometries: true,
      dropNulls: true,
      classValues: [24, 27], 
      classPoints: [nSamples[1], nSamples[0]]
    });
  
  Map.setOptions('SATELLITE');
  
  // Terrain data
  var dem = ee.Image('JAXA/ALOS/AW3D30_V1_1').select("AVE");  
  var slope = ee.Terrain.slope(dem).rename('slope');
  var slppost = ee.Image('projects/mapbiomas-raisg/MOSAICOS/slppost2_30_v2').rename('slppost');
  var shadeMask2 = ee.Image("projects/mapbiomas-raisg/MOSAICOS/shademask2_v2").rename('shade_mask2');
  
  var SamplesList = ee.List([]);

  years.forEach(function(year){
    var mosaic = mosaics
      .filter(ee.Filter.and(
        ee.Filter.eq('year', year),
        ee.Filter.inList('satellite', ['l4', 'l5', 'l7', 'lx', 'l8'])
      ))
      .filterBounds(regionLayer)
      .median()
      .addBands(dem.rename('elevation'))
      .addBands(slope)
      .addBands(slppost)
      .addBands(shadeMask2)
      .updateMask(regionMask);
    
    mosaic = _this.newIndex(mosaic, urbana_all_ref_raster, 1);
    
    var mosaicSel = mosaic
      .updateMask(mosaic.select('blue_median'))
      .select(featureSpace)
      .updateMask(classArea);
    
    print('MOSAIC ' + year, mosaicSel.bandNames());
    var trainingSamples = _this.getSamples(stableReference, mosaicSel, points);
    var training = trainingSamples.training;
    
    SamplesList = SamplesList.add(training.map(function(feature){
      return feature.set('year', year);
    }));
    
    if(yearsExport.indexOf(year) > -1) {
      Map.addLayer(mosaic, {
        bands: ['swir1_median', 'nir_median', 'red_median'],
        gain: [0.08, 0.06, 0.2]
      }, 'MOSAIC ' + year, false);
      
      Map.addLayer(mosaic, {
        bands: ['swir2_median', 'swir1_median', 'red_median'],
        gain: [0.1, 0.06, 0.1]
      }, 'True Color Mosaic ' + year, false);
      
      Map.addLayer(mosaic.select('nuaci_median2').updateMask(regionMask), {
        bands: ['nuaci_median2'],
        min: 0,
        max: 200,
        palette: ["504eff","1ffff4","32ff23","fff71d","ffc31d","ff0000"]
      }, 'NUACI ' + year, false);
    }  
  });
  
  // Display stable pixels
  Map.addLayer(stableReference, visStablePixels, 'Stable Pixels', true);
  
  SamplesList = ee.FeatureCollection(SamplesList).flatten();
  
  // Print sample count by ID
  var hist = SamplesList.aggregate_histogram('reference');
  print('Samples by ID:', hist);
  
  // Export samples to asset
  var fileName = 'urban-' + pathBase;
  var assetId = samplesAsset + fileName;
  Export.table.toAsset(SamplesList, fileName, assetId);
  
  var assetIdG = 'projects/mapbiomas-ecuador/assets/MAPBIOMAS-LULC/COLLECTION3/CROSS_CUTTING_THEMES/INFRAESTRUCTURE/STEP2_GEOMETRY/' + fileName;
    
  if(param.exportassets.geometries){
    Export.table.toAsset(GeometriesIE, 'geom-' + fileName, assetIdG);
  }

  var pts = ee.FeatureCollection(points);
  
  // Display training points
  _this.inputs.palette[27] = '560081';
  var eeColors = ee.List(_this.inputs.palette);
  
  var trainingPointsColor = pts.map(function(feature) {
    var c = feature.get("reference");
    return feature.set({
      "style": {
        "color": eeColors.get(c),
        "pointSize": 4
      }
    });
  });
  
  Map.addLayer(trainingPointsColor.style({"styleProperty": "style"}), {}, 'Training Points', true);
};

/**
 * Get mosaics from collection assets
 */
this.getMosaic = function(paths, regionId) {
  var amazonRegions = [40201, 40202, 40101, 40102, 40601];
  var mosaicRegion = regionId.toString().slice(0, 3);
  var isAmazon = false;
  
  amazonRegions.forEach(function(region){
    if(region == regionId){
      isAmazon = true;
    }
    return isAmazon;
  });
  
  var mosaics;
  if(isAmazon === true){
    mosaics = ee.ImageCollection('projects/mapbiomas-raisg/MOSAICOS/mosaics-2');
  } else {
    mosaics = ee.ImageCollection('projects/mapbiomas-raisg/MOSAICOS/mosaics-pathrow-2');
  }
  
  print("Mosaics loaded. Collection size:", mosaics.size().getInfo());
  return mosaics;
};

/**
 * Calculate new urban indices
 */
this.newIndex = function(image, urbana_all_ref, threshold) {
  var uNTL = urbana_all_ref.gte(threshold);
  var ndvi = image.expression(
    'float(nir - red)/(nir + red)', {
      'nir': image.select('nir_median'),
      'red': image.select('red_median'),
    });
  var ndwi = image.expression(
    'float(swir1 - green)/(swir1 + green)', {
      'swir1': image.select('swir1_median'),
      'green': image.select('green_median'),
    });
  var ndbi = image.expression(
    'float(swir1 - nir)/(swir1 + nir)', {
      'nir': image.select('nir_median'),
      'swir1': image.select('swir1_median')
    });
  
  var nuaci = image.expression(
    'float(uNTL) * (1.0 - sqrt(pow((NDWI + 0.05), 2) + (pow((NDVI + 0.1), 2) + (pow((NDBI + 0.1), 2)))))', 
    {
      'uNTL': uNTL,
      'NDVI': ndvi,
      'NDBI': ndbi,
      'NDWI': ndwi
    }).multiply(100).add(100).byte().rename(["nuaci_median2"]);
  
  nuaci = ee.Image(1).where(nuaci, nuaci).rename(["nuaci_median2"]);
  
  return image.addBands(nuaci.select([0], ['nuaci_median2']));
};

/**
 * Get region of interest (ROI) based on classification region
 */
this._getRegion = function(regionPath, regionIds){
  var setVersion = function(item) { return item.set('version', 1); };
  var region = ee.FeatureCollection(regionPath).filter(ee.Filter.eq('id_regionC', regionIds));
  var regionMask = region.map(setVersion).reduceToImage(['version'], ee.Reducer.first());
  
  return {
    vector: region,
    rasterMask: regionMask
  };
};

/**
 * Apply inclusion/exclusion masks
 */
this.inclus_exclu = function(layer, inclusion, exclusion){
  var inclusionRegions = ee.FeatureCollection(inclusion)
    .reduceToImage(['value'], ee.Reducer.first())
    .eq(1);
  var exclusionRegions = ee.FeatureCollection(exclusion)
    .reduceToImage(['value'], ee.Reducer.first())
    .eq(1);
  
  layer = layer.where(exclusionRegions.eq(1), 0).selfMask();
  layer = ee.Image(0)
    .where(layer.eq(1), 1)
    .where(inclusionRegions.eq(1), 1)
    .selfMask();
  
  return layer;
};

/**
 * Remap areas defined by polygons
 */
this.remapWithPolygons = function(stablePixels, polygons) {
  if(polygons.length > 0) {
    polygons.forEach(function(polygon) {
      var excluded = polygon.map(function(layer) {
        var area = stablePixels.clip(layer);
        var from = ee.String(layer.get('original')).split(',');
        var to = ee.String(layer.get('new')).split(',');
        
        from = from.map(function(item) { return ee.Number.parse(item); });
        to = to.map(function(item) { return ee.Number.parse(item); });
        
        return area.remap(from, to);
      });
      
      excluded = ee.ImageCollection(excluded).mosaic();
      stablePixels = excluded.unmask(stablePixels).rename('reference');
      stablePixels = stablePixels.mask(stablePixels.neq(0));
    });
  }
  
  return stablePixels;
};

/**
 * Extract sample points from reference and mosaic
 */
this.getSamples = function(reference, mosaic, points) {
  var training = reference
    .addBands(mosaic)
    .sampleRegions({
      collection: points,
      properties: ['reference'],
      scale: 30,
      geometries: true,
      tileScale: 4
    });
  
  return {
    points: points, 
    training: training 
  };
};

return this.init(param);

};

var Samples = new SampleUrban(param);