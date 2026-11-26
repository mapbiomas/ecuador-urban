/**
 * @name
 *      P04-stack-to-multiband.js
 * 
 * @description
 *      Script that merges infrastructure classification data when classified by periods
 * 
 * @author
 *      Mapbiomas Ecuador Team
 *
 * @version
 *      1.0.0
 *
 * @Date
 *      08/29/2025
 */
var param = {
  country         : 'ECUADOR',
  region          : 40606,
  versionList     : ['11', '21', '31', '41'],
  yearsPreview    : [2021, 2022],
  outputVersion   : 1,
  dirPath         : require('users/mapbiomasecuador/LULC:COLECCION3/05-modules/CollectionDirectories.js').paths,
};

var palettes = require('users/mapbiomas/modules:Palettes.js');

// Load region of interest
var region = ee.FeatureCollection(param.dirPath.pathRegClassInfraAct)
              .filterMetadata('id_regionC', "equals", param.region);

// Function to set version property
var setVersion = function (item) {
    return item.set('version', 1);
  };
  
// Create raster mask from region
var regionRaster = region
                        .map(setVersion)
                        .reduceToImage(['version'], ee.Reducer.first());
                        
// Load mosaics for visualization
var mosaic = ee.ImageCollection(param.dirPath.mosaicRaisgAct)
            .merge(ee.ImageCollection(param.dirPath.mosaicPacificoAct))
            .filterBounds(region)
            .select(['swir1_median', 'nir_median', 'red_median']);

// Load classification images from different periods
var imageCollection = ee.ImageCollection(param.dirPath.pathClassificationInfraPreAct.slice(0,-1))
            .filterMetadata('region', 'equals', param.region)
            .filter(ee.Filter.inList('version', param.versionList))
            .toBands();

// Function to extract year from band name
var renameBands = function(bandName) {
    return ee.String(bandName).replace('.*(classification_[0-9]{4}).*', '$1');
};

// Get current and new band names
var currentBandNames = imageCollection.bandNames();
var newBandNames = currentBandNames.map(renameBands);

// Rename all bands and apply region mask
var classificationStack = imageCollection.rename(newBandNames).updateMask(regionRaster);

// Set metadata
classificationStack = classificationStack.byte()
                  .set('region', param.region)
                  .set('country', param.country)
                  .set('version', param.outputVersion.toString())
                  .set('description', 'stack');
                      
// Export asset
var outputAsset = param.dirPath.pathClassificationInfraPreAct.slice(0,-1);                      
var imageName = param.country + '-' + param.region + '-' + param.outputVersion;
print('Output Image:', classificationStack);

Export.image.toAsset({
      'image': classificationStack,
      'description': imageName,
      'assetId': outputAsset + '/' + imageName,
      'pyramidingPolicy': {
          '.default': 'mode'
      },
      'region': region.geometry().bounds(),
      'scale': 30,
      'maxPixels': 1e13
  });

// Display region boundary
Map.addLayer(region.style({ fillColor: "FF000000", color: "FF0000"}), {}, 'Region', false)   

// Visualize results for preview years
param.yearsPreview.forEach(function(year) {
    
      var visParams = {
          'bands': ['classification_' + year],
          'min': 0,
          'max': 34,
          'palette': palettes.get('classification2'),
          'format': 'png'
      };
  
      // Get mosaic for current year
      var yearMosaic = mosaic.filterMetadata('year', 'equals', year);
      if (year == 2022 || year == 2023 || year == 2024){
        yearMosaic = yearMosaic.filterMetadata('satellite', 'equals', 'l8');
      }
      if (year == 2025){
        yearMosaic = mosaic.filterMetadata('year', 'equals', 2024);
        yearMosaic = yearMosaic.filterMetadata('satellite', 'equals', 'l9');
      }
      yearMosaic = yearMosaic.mosaic().clip(region);
      
      // Display mosaic
      Map.addLayer(
        yearMosaic,
        {
          bands: ['swir1_median', 'nir_median', 'red_median'],
          gain: [0.08, 0.06, 0.2]
        },
        'MOSAIC ' + year.toString(), false
      );
      
      // Display classification
      Map.addLayer(
        classificationStack,
        visParams,
        'Classification ' + year, false);
});