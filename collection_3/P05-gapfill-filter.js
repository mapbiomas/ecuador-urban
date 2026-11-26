/**
 * @name
 *      P05-gapfill-filter.js
 * 
 * @description
 *      Script that performs gap filling for infrastructure data in RAISG area
 * 
 * @author
 *      Mapbiomas Ecuador Team
 *
 * @version
 *      1.0.0 
 *
 * @Date
 *      01/28/2025
 *      05/08/2025 Modified by Fabricio Garcés
 */
 
var regionList = [
    // //ANDES
          [40603,'1'],
          // [40102,'2'],
          // [40201,'2'],
          // [40202,'2'],
          // [40605,'2222'],
];
var step = 'classification'; // classification or classification-ft

for (var ireg = 0; ireg < regionList.length; ireg++) {

var param = {
    code_region: regionList[ireg][0],
    country: 'ECUADOR',
    year: 2024,  // Visualization only  
    version_input: regionList[ireg][1],
    version_output: '9997', // 
   };
print(param.code_region);

// Directory module
var dirPath = require('users/mapbiomasecuador/LULC:COLECCION3/05-modules/CollectionDirectories.js').paths;
var assetUrbanClass;
if(step === 'classification'){
  assetUrbanClass = dirPath.pathClassificationInfraPreAct.slice(0,-1);
} else if (step === 'classification-ft'){
  assetUrbanClass = dirPath.pathClassificationInfraActFilter.slice(0,-1);
} else {
  print('Incorrect information entered');
}

var outputAsset = dirPath.pathClassificationInfraActFilter.slice(0,-1);
var assetCollection5 = dirPath.integrationPublicColAnt;

var assetMosaic = dirPath.mosaicPacificoAct;
var assetMosaic2 = dirPath.mosaicRaisgAct;

var assetRegions = dirPath.pathRegClassInfraAct;
var palettes = require('users/mapbiomas/modules:Palettes.js');
var eePalettes = require('users/gena/packages:palettes');

var regions = ee.FeatureCollection(assetRegions)
                .filterMetadata('id_regionC', "equals", param.code_region);
var mosaicRegion = param.code_region.toString().slice(0, 3);

var setVersion = function(item) { return item.set('version', 1); };

var regionRaster = regions
                      .map(setVersion)
                      .reduceToImage(['version'], ee.Reducer.first());
                      
var collectMosaic = ee.ImageCollection(assetMosaic)
            .merge(ee.ImageCollection(assetMosaic2))
            .filterBounds(regions)
            .select(['swir1_median', 'nir_median', 'red_median']);
            
var mosaic = collectMosaic.filterMetadata('year', 'equals', param.year);

var classification = ee.ImageCollection(assetUrbanClass)
                      .filterMetadata('region', 'equals', Number(param.code_region))
                      .filterMetadata('version', 'equals', param.version_input)
                      .filterMetadata('descripcion', 'equals', 'stack')
                      .mosaic();
                      
print('Classification', classification);

var years = ee.List.sequence(1985, 2024).getInfo();

/**
 * User defined functions
 */
var applyGapFill = function (image) {
    var bandNames = image.bandNames();

    // apply the gap fill from t0 to tn
    var imageFilledt0tn = bandNames.slice(1)
        .iterate(
            function (bandName, previousImage) {
                var currentImage = image.select(ee.String(bandName));
                previousImage = ee.Image(previousImage);
                currentImage = currentImage.unmask(
                    previousImage.select([0]));
                return currentImage.addBands(previousImage);
            }, 
            ee.Image(image.select([bandNames.get(0)]))
        );

    imageFilledt0tn = ee.Image(imageFilledt0tn);

    // apply the gap fill from tn to t0
    var bandNamesReversed = bandNames.reverse();

    var imageFilledtnt0 = bandNamesReversed.slice(1)
        .iterate(
            function (bandName, previousImage) {
                var currentImage = imageFilledt0tn.select(ee.String(bandName));
                previousImage = ee.Image(previousImage);
                currentImage = currentImage.unmask(
                    previousImage.select(previousImage.bandNames().length().subtract(1)));
                return previousImage.addBands(currentImage);
            }, 
            ee.Image(imageFilledt0tn.select([bandNamesReversed.get(0)]))
        );

    imageFilledtnt0 = ee.Image(imageFilledtnt0).select(bandNames);
    return imageFilledtnt0;
};

// Get output version based on loop
var version_input = param.version_input;
var version_output = param.version_output;

var image = classification;

// Get band names list 
var bandNames = ee.List(
    years.map(
        function (year) {
            return 'classification_' + String(year);
        }
    )
);

// Generate a histogram dictionary of [bandNames, image.bandNames()]
var bandsOccurrence = ee.Dictionary(
    bandNames.cat(image.bandNames()).reduce(ee.Reducer.frequencyHistogram())
);

print('Bands occurrence', bandsOccurrence);

// Insert a masked band 
var bandsDictionary = bandsOccurrence.map(
    function (key, value) {
        return ee.Image(
            ee.Algorithms.If(
                ee.Number(value).eq(2),
                image.select([key]).byte(),
                ee.Image().rename([key]).byte().updateMask(image.select(0))
            )
        );
    }
);

// Convert dictionary to image
var imageAllBands = ee.Image(
    bandNames.iterate(
        function (band, image) {
            return ee.Image(image).addBands(bandsDictionary.get(ee.String(band)));
        },
        ee.Image().select()
    )
);

// Identify pixel mask
print('Image all bands pre', imageAllBands);

years.forEach(function(year){
    var imageYear = imageAllBands.select('classification_' + year);
    var mosaicYear = collectMosaic
        .filter(ee.Filter.and(
            ee.Filter.eq('year', year),
            ee.Filter.bounds(regions)
        ));
    
    mosaicYear.size().evaluate(function(size) {
        if (size === 0) {
            print(year + ' - Year without mosaic');
        } else if (size > 0){
            mosaicYear = mosaicYear.mosaic()
                .select(['swir1_median']);
            var band0 = imageYear.updateMask(mosaicYear.unmask().neq(0));
            imageAllBands = imageAllBands.addBands(band0.rename('classification_' + year), null, true);
        }
    });
});

print('Image all bands', imageAllBands);

// Generate image pixel years
var imagePixelYear = ee.Image.constant(years)
    .updateMask(imageAllBands)
    .rename(bandNames);

// Apply the gap fill
var imageFilledtnt0 = applyGapFill(imageAllBands);
var imageFilledYear = applyGapFill(imagePixelYear);

/**
 * Export images to asset
 */
var imageName = param.country + '-' + param.code_region + '-' + version_output;

imageFilledtnt0 = imageFilledtnt0.select(bandNames)
                  .set('region', param.code_region)
                  .set('country', param.country)
                  .set('version', version_output)
                  .set('description', 'gapfill')
                  .set('step', 'S04-1');
                  
print('Filled image', imageFilledtnt0);

Export.image.toAsset({
    'image': imageFilledtnt0.byte(),
    'description': imageName,
    'assetId': outputAsset + '/' + imageName,
    'pyramidingPolicy': {
        '.default': 'mode'
    },
    'region': regions.geometry().bounds(),
    'scale': 30,
    'maxPixels': 1e13
});

var imageNameGapFill = param.country + '-' + param.code_region + '-' + version_output + '-metadata';

Export.image.toAsset({
    'image': imageFilledYear.byte()
        .set('region', param.code_region)
        .set('country', param.country)
        .set('version', version_output)
        .set('description', 'gapfill metadata')
        .set('step', 'S04-1'),
    'description': imageNameGapFill,
    'assetId': outputAsset + '/' + imageNameGapFill,
    'pyramidingPolicy': {
        '.default': 'mode'
    },
    'region': regions.geometry().bounds(),
    'scale': 30,
    'maxPixels': 1e13
});

/**
 * Layers visualization
 */
var vis = {
    'bands': ['classification_' + param.year],
    'min': 0,
    'max': 34,
    'palette': palettes.get('classification2'),
    'format': 'png'
};

Map.addLayer(mosaic.mosaic().updateMask(regionRaster), {
    'bands': ['swir1_median', 'nir_median', 'red_median'],
    'gain': [0.08, 0.06, 0.08],
    'gamma': 0.65
}, 'Mosaic-' + param.year, false);
  
Map.addLayer(
    classification.select('classification_' + param.year),
    vis,
    'Original classification ' + param.year, false);

Map.addLayer(
    imageFilledtnt0,
    vis,
    'Gap fill classification ' + param.code_region + ' ' + param.year, false);

Map.addLayer(imageFilledYear,
    {
        'bands': ['classification_' + param.year],
        'min': 1985,
        'max': 2025,
        'palette': eePalettes.colorbrewer.YlOrBr[9],
        'format': 'png'
    },
    'Metadata image', false
);

Map.addLayer(
    regions.style({
        "color": "ff0000",
        "fillColor": "ff000000"
    }),
    {
        "format": "png"
    },
    'Region ' + param.code_region,
    false);
}