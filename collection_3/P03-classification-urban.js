var inclusion = /* color: #d63d0a */ee.FeatureCollection([]),
    exclusion = /* color: #04fffc */ee.FeatureCollection([]);
/**
 * @name
 *      P03-classification-urban.js
 * 
 * @description
 *      Script that performs annual classification of infrastructure data
 * 
 * @authors
 *      Mapbiomas Ecuador Team
 *
 * @version
 *      1.0.0
 *
 * @Date
 *      01/28/2025
 *      04/22/2025 Modified by Fabricio Garces
 */
// STEP 3
// CLASSIFICATION

var param = {
  regionId: 40201,                // Region to classify, different from general map
  country: 'ECUADOR',            // Country being processed
  trees: 120,                    // Number of trees for Random Forest (10-20 for visualization, 120 for export)
  // Period usage for Pacific regions
  period: {
    use: false,
    period: 'p1',
    //p1: 1985-1990
    //p2: 1991-2000
    //p3: 2001-2008
    //p4: 2009-2023
  },
  mosaicSatellites: ['l4','l5','l7','lx','l8'], // Excluding Landsat 9 due to classifier
  yearsExport: [                // Years to export classification
 2024
  ],
  yearsPreview: [               // Years to visualize classification
 2024
  ],
  
  addRegion: true,
      
  tileScale: 8,                 // Visualization scale
  
  addSamples: {
    activate: true,            // True if samples from own region are available
    inputVersionSample: 999,
  },
  
  getSamplesFromRegions: {
    activate: false,              // True to use samples from other regions
    regions: [40101, 40201, 40303],
    period: [ 'p1',  'p1', 'p4'],
    version: [   1 ,    1 ,   100]
  },
  
  addSamplesToMap: true,    // Load samples to map
  
  // Change classification area version based on previous collection
  inputVersionArea: '1',    // '1', '1-Col4', '2-Col4'  
  
  outVersionClass: '1',
  
  globalSurfaceWater: 30,  // 0-100 threshold for masking water
  
  additionalSamples: { // STABLE SAMPLES 
    polygons: [],
    classes: [], // classes in polygon order
    points: []   // Number of samples to add per class
  },
  
  additionalSamplesNoStable: { // NON-STABLE SAMPLES
    polygons: [],  // Non-stable samples count equals total pixels intersecting mosaic (no sampling)
  },
  
  classificationArea: {   // Include or exclude classification area with Buffer 
    versionClassArea: 1,   // Classification area with Buffer
    inclusion: inclusion,  // Adds work area to classArea
    exclusion: exclusion,  // Excludes work area from classArea
    useshp: true,          // Enable if exported SHP with inclusion/exclusion polygons exists
    shpVersion: 1
  },
  
  // Creates probability map
  probabilityMap:{
    activate: true,
    classesToMap: ['24', '27'], // '22', '13', '21', '25', '33', '34', '27'
    addToMap: true,
    probabilityThreshold: 0.75,
  },
  // Directory module
  dirPath: require('users/mapbiomasecuador/LULC:COLECCION3/05-modules/CollectionDirectories.js').paths,
  overwrite: false,       // ****CAUTION (Deletes ASSETS)
};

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
  "nuaci_median2"
];

var Urban = function(param){
  
  this.param = param;
  
  this.inputs = {
    mosaics: [
      param.dirPath.mosaicRaisgAct,
      param.dirPath.mosaicPacificoAct
    ],
    _regions: param.dirPath.pathRegClassInfraBufAct,
    // Load classification areas generated for previous regions
    _clasificacionArea: 'projects/mapbiomas-ecuador/assets/MAPBIOMAS-LULC/COLLECTION3/CROSS_CUTTING_THEMES/INFRAESTRUCTURE/STEP1_REGIONS/URBANA-REF-ACCUM-ECUADOR-' + param.regionId + '-' + param.inputVersionArea,
    samples: param.dirPath.pathSamplesInfraAct,
    result: param.dirPath.pathClassificationInfraPreAct,
    urbana_all_ref: param.dirPath.pathUrbanaAllRefV2,
    shpIncluExclu: 'projects/mapbiomas-raisg/MUESTRAS/ECUADOR/COLECCION4/TRANSVERSALES/URBANA/STEP2_GEOMETRY/urban-' + param.regionId + '-' + param.country + '-' + param.classificationArea.shpVersion,
    yearsPreview: param.yearsPreview,
    years: param.yearsExport,
    palette: require('users/mapbiomas/modules:Palettes.js').get('classification2')
  };
  
  this.init = function(param){
    
    // Set satellite as default view
    Map.setOptions({
      mapTypeId: 'SATELLITE'
    });
    
    var _this = this;
    var regionId = param.regionId;
    var regionAsset = _this.inputs._regions;
    var country = param.country;
    var gswThreshold = param.globalSurfaceWater;
    var assetclassArea = _this.inputs._clasificacionArea;
    var urbana_all_ref = _this.inputs.urbana_all_ref;
    var samples = param.addSamples;
    var samplesFromRegions = param.getSamplesFromRegions;
    
    var additionalSamples = param.additionalSamples;
    var variables = featureSpace;
    var trees = param.trees;
    
    if (samples.activate){
      var version_input = samples.inputVersionSample.toString();
      print('Sample version input:', version_input);
    }

    var classes = param.probabilityMap.classesToMap;
    var classIds = [];
    for (var p in classes){
      classIds[p] = 'Id_' + classes[p];
    }
    print('Class IDs for probability map:', classIds);
    param.probabilityMap.classesToMap = classIds;
    
    var version_out = param.outVersionClass;
    var palette = _this.inputs.palette;
    
    var samplesPath = _this.inputs.samples;
    var assetMosaics = _this.inputs.mosaics;
    var years = _this.inputs.years;
    var yearsPreview = _this.inputs.yearsPreview;
    var outputPath = _this.inputs.result;
    
    // Region
    var region = _this._getRegion(regionAsset, regionId);
    var regionMask = region.rasterMask;
    var regionLayer = region.vector;
    if (param.addRegion){
      Map.addLayer(regionLayer.style({'color': '#ED02FC', 'fillColor': '#80004000'}), {}, 'Region', false);
    }

    // Mosaics
    var mosaic = ee.ImageCollection('projects/mapbiomas-raisg/MOSAICOS/mosaics-2')
              .merge(ee.ImageCollection('projects/mapbiomas-raisg/MOSAICOS/mosaics-pathrow-2'))
              .filterBounds(region.vector);
    
    var classArea, pathBase;
    
    if(param.period.use === true){
      pathBase = 'urban-' + param.regionId + '-' + param.country + '-' + param.period.period + '-' + samples.inputVersionSample;
      classArea = ee.Image(assetclassArea).updateMask(regionMask);
    } else {
      pathBase = 'urban-' + param.regionId + '-' + param.country + '-' + samples.inputVersionSample;
      classArea = ee.Image(assetclassArea).updateMask(regionMask);
    }
    
    if(param.classificationArea.useshp){
      var inclusionSHP = ee.FeatureCollection(_this.inputs.shpIncluExclu).filter(ee.Filter.eq('type', 'inclusion'));
      var exclusionSHP = ee.FeatureCollection(_this.inputs.shpIncluExclu).filter(ee.Filter.eq('type', 'exclusion'));
      classArea = _this.inclus_exclu(classArea, inclusionSHP, exclusionSHP);
      Map.addLayer(inclusionSHP, {}, 'Inclusion SHP', false);
      Map.addLayer(exclusionSHP, {}, 'Exclusion SHP', false);
    }
    classArea = _this.inclus_exclu(classArea, param.classificationArea.inclusion, param.classificationArea.exclusion);
    
    // All-years training polygons
    var trainingSamples = ee.FeatureCollection([]);
    var samplesAsset;
    if (samples.activate){
      samplesAsset = pathBase;
      trainingSamples = ee.FeatureCollection(samplesPath + samplesAsset);
    }
    
    if (samplesFromRegions.activate){
      samplesFromRegions.regions.forEach(function(region){
        samplesAsset = 'urban-' + region + '-' + country + '-' + 1;
        var newSamples = ee.FeatureCollection(samplesPath + samplesAsset);
        trainingSamples = trainingSamples.merge(newSamples);
      });
    }
    
    // Define classifier
    var classifier = ee.Classifier.smileRandomForest({
      numberOfTrees: trees, 
      variablesPerSplit: 1
    });
    
    // Terrain data
    var dem = ee.Image('JAXA/ALOS/AW3D30_V1_1').select("AVE");  
    var slope = ee.Terrain.slope(dem).rename('slope');
    var slppost = ee.Image('projects/mapbiomas-raisg/MOSAICOS/slppost2_30_v3').rename('slppost');
    var shadeMask2 = ee.Image("projects/mapbiomas-raisg/MOSAICOS/shademask2_v3").rename('shade_mask2');
    var water = ee.Image("JRC/GSW1_2/GlobalSurfaceWater")
      .select('occurrence')
      .gte(gswThreshold)
      .selfMask();
    Map.addLayer(water, {palette: 'blue'}, 'Water', false);
    
    var classifiedImage = ee.Image().byte();
    
    var urbana_all_ref_raster = ee.Image(urbana_all_ref);
    
    // Merge all polygons for non-stable samples
    var regionsNoStableSample = ee.FeatureCollection(param.additionalSamplesNoStable.polygons).flatten();
    var yearst0 = regionsNoStableSample.aggregate_min('t0').getInfo();
    var yearst1 = regionsNoStableSample.aggregate_max('t1').getInfo();

    // Iterate by years
    years.forEach(function(year) {
      
      var mapAdd = false;
      
      yearsPreview.forEach(function(yearP){
        if (year == yearP){
          mapAdd = true;
        }
      });
      
      // Mosaics
      var yearMosaic = mosaic.filter(ee.Filter.eq('year', year))
        .filterBounds(regionLayer)
        .median()
        .addBands(dem.rename('elevation'))
        .addBands(slope)
        .addBands(slppost)
        .addBands(shadeMask2)
        .updateMask(regionMask);
      
      yearMosaic = _this.newIndex(yearMosaic, urbana_all_ref_raster, 1);
      
      var yearMosaicSel = yearMosaic.select(featureSpace);
      yearMosaicSel = yearMosaicSel.updateMask(yearMosaicSel.select('blue_median').gte(0)).updateMask(classArea);
      
      if (mapAdd){
        Map.addLayer(
          yearMosaic, 
          {
            bands: ['swir2_median', 'swir1_median', 'red_median'],
            gain: [0.1, 0.06, 0.1]
          }, 
          'TRUE COLOR MOSAIC ' + year,
          false
        );
        
        Map.addLayer(yearMosaic, {
          bands: ['swir1_median', 'nir_median', 'red_median'],
          gain: [0.08, 0.06, 0.2]
        }, 
        'MOSAIC ' + year, 
        false);
      }
      
      // Samples
      var yearSamples = trainingSamples.filterMetadata('year', 'equals', year)
        .map(function(feature){
          return _this.removeProperty(feature, 'year');
        });
      
      // Additional stable samples
      if(additionalSamples.polygons.length > 0){
        var newSamples = _this.resampleCover(yearMosaic, additionalSamples);
        yearSamples = yearSamples.merge(newSamples);
      }
      
      // Additional non-stable samples
      if(param.additionalSamplesNoStable.polygons.length > 0 && year >= yearst0 && year <= yearst1){
        var polygonsYear = regionsNoStableSample
          .filterBounds(regionLayer)
          .filter(ee.Filter.and(
            ee.Filter.lte('t0', year), 
            ee.Filter.gte('t1', year)
          ));
        
        var newNoStableSamples = yearMosaicSel.sampleRegions(polygonsYear, ['reference'], 30, null, 4, true);
        print('Additional non-stable samples count:', newNoStableSamples.size());
        yearSamples = yearSamples.merge(newNoStableSamples);
      }
      
      // Display samples on map
      if(param.addSamplesToMap && mapAdd) {
        var styledSamples = ee.FeatureCollection(yearSamples).map(function(feat) {
          var reference = feat.getNumber('reference');
          var color = ee.Algorithms.If(
            reference.eq(24), 'red',
            ee.Algorithms.If(reference.eq(27), 'purple', 'gray')
          );
          return feat.set('style', { color: color, pointSize: 2 });
        });
        Map.addLayer(styledSamples.style({styleProperty: 'style'}), {}, 'Samples ' + year, false);
      }
      
      // Classification
      var classified = _this.classifyRandomForests(
        yearMosaicSel, classifier, yearSamples, param, year
      );
      
      var name = 'classification_' + year.toString();
      classified = classified.where(water.eq(1), 27);
      classifiedImage = classifiedImage.addBands(classified.rename(name));
      
      // Display classification
      if (mapAdd){
        Map.addLayer(classified.rename(name).updateMask(classArea), {
          min: 0, 
          max: 34,
          palette: _this.inputs.palette
        }, 
        'CLASSIFICATION ' + year, 
        false);
      }
    });
    
    Map.addLayer(classArea, {palette: 'fcff00'}, 'Classification Area', false);
    
    // Color bar for probability map
    var makeColorBarParams = function (palette) {
      return {
        bbox: [0, 0, 1, 0.1],
        dimensions: '100x8',
        format: 'png',
        min: 0,
        max: 1,
        palette: palette,
      };
    };
  
    var colorBar = ui.Thumbnail({
      image: ee.Image.pixelLonLat().select(0),
      params: makeColorBarParams(["606060","29ff7f","6638c0","ff0000"]),
      style: {stretch: 'horizontal', margin: '0px 10px', maxHeight: '150px', width: '400px'},
    });
    
    var minValue = 0;
    var maxValue = 100;
    var legendLabels = ui.Panel({
      widgets: [
        ui.Label(minValue, {margin: '10px 5px', fontSize: '15px'}),
        ui.Label(((maxValue + minValue) / 2), {margin: '6px 8px', textAlign: 'center', stretch: 'horizontal', fontSize: '15px'}),
        ui.Label(maxValue, {margin: '6px 8px', fontSize: '15px'})
      ],
      layout: ui.Panel.Layout.flow('horizontal')
    });
  
    var legendTitle = ui.Label({
      value: 'Confidence or Probability (%)',
      style: {
        fontWeight: 'bold',
        margin: '6px 8px',
        fontSize: '15px'
      }
    });
  
    var legendPanel = ui.Panel(legendTitle).add(colorBar).add(legendLabels);
    legendPanel.style().set({
      position: 'bottom-right'
    });
    Map.add(legendPanel);
    
    // Export image to asset
    samplesAsset = 'urban-' + regionId + '-' + country;
    var siteName = samplesAsset.toUpperCase() + '-' + version_out;

    classifiedImage = classifiedImage.slice(1).updateMask(classArea).byte()
      .set({
        region: regionId,
        country: country,
        method: 'Random forest',
        version: version_out
      });
      
    if(param.overwrite) {
      ee.data.deleteAsset(outputPath + siteName);
    }
    
    print('Classified image:', classifiedImage);
    Export.image.toAsset({
      image: classifiedImage,
      description: siteName,
      assetId: outputPath + siteName,
      region: regionLayer.geometry().bounds(),
      scale: 30,
      maxPixels: 1e13
    });
  };
  
  /**
   * Inclusion/Exclusion function
   */
  this.inclus_exclu = function(layer, inclusion, exclusion){
    var inclusionRegions = ee.FeatureCollection(inclusion)
      .reduceToImage(['value'], ee.Reducer.first())
      .eq(1);
    var exclusionRegions = ee.FeatureCollection(exclusion)
      .reduceToImage(['value'], ee.Reducer.first())
      .eq(1);
    
    layer = layer.where(exclusionRegions.eq(1), 0).selfMask();
    layer = ee.Image(0).where(layer.eq(1), 1).where(inclusionRegions.eq(1), 1).selfMask();
    
    return layer;
  };
  
  /**
   * Function for taking additional samples
   */
  this.resampleCover = function(mosaic, additionalSamples) {
    var polygons = additionalSamples.polygons,
        classIds = additionalSamples.classes,
        points = additionalSamples.points,
        newSamples = [];
    
    polygons.forEach(function(polygon, i) {
      var newSample = mosaic.sample({
        numPixels: points[i],
        region: polygon,
        scale: 30,
        projection: 'EPSG:4326',
        seed: 1,
        geometries: true,
        tileScale: param.tileScale
      })
      .map(function(item) { return item.set('reference', classIds[i]); });
      
      newSamples.push(newSample);
    });
    
    return ee.FeatureCollection(newSamples).flatten();
  };


  /**
   * Calculate new urban index (NUACI)
   */
  this.newIndex = function(image, urbana_all_ref, threshold) {
    var uNTL = urbana_all_ref.gte(threshold);
    var ndvi = image.expression('float(nir - red)/(nir + red)', {
      'nir': image.select('nir_median'),
      'red': image.select('red_median'),
    });
    var ndwi = image.expression('float(swir1 - green)/(swir1 + green)', {
      'swir1': image.select('swir1_median'),
      'green': image.select('green_median'),
    });
    var ndbi = image.expression('float(swir1 - nir)/(swir1 + nir)', {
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
      }
    ).multiply(100).add(100).byte().rename(["nuaci_median2"]);
    
    nuaci = ee.Image(1).where(nuaci, nuaci).rename(["nuaci_median2"]);
    
    return image.addBands(nuaci.select([0], ['nuaci_median2']));
  };

  /**
   * Generate region of interest (ROI) based on classification region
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
   * Random Forest classifier with conditional checks
   */
  this.classifyRandomForests = function(mosaic, classifier, samples, param, year) {
    var bands = mosaic.bandNames();
    var nBands = bands.size();
    var points = samples.size();
    
    var nClassSamples = samples
      .reduceColumns(ee.Reducer.toList(), ['reference'])
      .get('list');
      
    nClassSamples = ee.List(nClassSamples).reduce(ee.Reducer.countDistinct());
    
    var _classifier = ee.Classifier(
      ee.Algorithms.If(
        ee.Algorithms.IsEqual(nBands, 0),
        null, 
        ee.Algorithms.If(
          ee.Algorithms.IsEqual(nClassSamples, 1),
          null,
          classifier.train(samples, 'reference', bands)
        )
      )
    );
    
    var classified = ee.Image(
      ee.Algorithms.If(
        ee.Algorithms.IsEqual(points, 0),
        ee.Image().rename('classification'),
        ee.Algorithms.If(
          ee.Algorithms.IsEqual(nBands, 0),
          ee.Image().rename('classification'),
          ee.Algorithms.If(
            ee.Algorithms.IsEqual(nClassSamples, 1),
            ee.Image().rename('classification'),
            mosaic.classify(_classifier)
          )
        )
      )
    ).toByte();
    
    classified = classified
      .where(classified.neq(24), 27)
      .where(classified.eq(24), 24);
    
    if(param.probabilityMap.activate) {
      print('Probability map activated');
      var probability = _classifier.setOutputMode('MULTIPROBABILITY');
      var probClassification = mosaic.classify(probability);
      var classIds = param.probabilityMap.classesToMap;
      var classId = classIds[0];
      var probabilities = probClassification.arrayFlatten([classIds]).select(classId);
      
      if (param.probabilityMap.addToMap){
        Map.addLayer(probabilities, {
          opacity: 1,
          bands: ['Id_24'],
          palette: ["606060","29ff7f","6638c0","ff0000"]
        }, 'Probability ' + year, false);
      }
      
      var thresholdValue = param.probabilityMap.probabilityThreshold;
      var probabilityMask = probabilities.gte(thresholdValue);
      classified = classified.multiply(ee.Image(0)).add(ee.Image(27)).blend(classified.mask(probabilityMask));
    }
    
    return classified;
  };
  
  /**
   * Utility method to remove property from feature
   */
  this.removeProperty = function(feature, property) {
    var properties = feature.propertyNames();
    var selectProperties = properties.filter(ee.Filter.neq('item', property));
    return feature.select(selectProperties);
  };
  
  return this.init(param);
};

var Urban = new Urban(param);
