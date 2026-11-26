/**
 * @name
 *      P09-spatial-filter.js
 * 
 * @description
 *      Script that performs spatial filtering for infrastructure data
 * 
 * @author
 *      Mapbiomas Ecuador Team
 *
 * @version
 *      1.0.0
 *
 * @Date
 *      01/28/2025
 *      07/14/2025 Modified by Fabricio Garces
 */

var param = {
    country: 'ECUADOR',            // Classification country
    code_region: 40603,            // Classification region
    yearsPreview: [2000, 2024],    // Visualization only
    period: [1985, 2024],          // Year range to process
    step: 'filters',               // classification or filters
    version_input: 9999,           // Input version 
    version_output: 9998,          // Output version 
    eightConnected: true,          // Connection directions (8-connectivity)
    min_connect_pixel: 5,          // Minimum number of connected pixels
    plot: {
        plotGraph: true,           // true to print graph, false to not print
        classGraph: 24,            // Class to plot in console (both original and filtered)
    },
    dirPath: require('users/mapbiomasecuador/LULC:COLECCION3/05-modules/CollectionDirectories.js').paths,
};

// Output prefix
var outputPrefix = param.country + '-' + param.code_region + '-' + param.version_output;

// Output path
var dirOut = param.dirPath.pathClassificationInfraActFilter.slice(0, -1);

// Mosaic paths
var assetMosaic = [param.dirPath.mosaicPacificoAct, param.dirPath.mosaicRaisgAct];

// Load region
var assetRegions = param.dirPath.pathRegClassInfraAct;
var region = ee.FeatureCollection(assetRegions)
    .filterMetadata('id_regionC', 'equals', param.code_region);
Map.addLayer(region.style({ fillColor: "FF000000", color: "FF0000"}), {}, 'Region');

var setVersion = function(item) { return item.set('version', 1); };
var regionRaster = region
    .map(setVersion)
    .reduceToImage(['version'], ee.Reducer.first());

// Load palettes
var palettes = require('users/mapbiomas/modules:Palettes.js').get('classification2');

// Load mosaics
var mosaic = ee.ImageCollection(assetMosaic[0])
    .merge(ee.ImageCollection(assetMosaic[1]))
    .filter(ee.Filter.bounds(region))
    .select(['swir1_median', 'nir_median', 'red_median']);

// Determine input directory based on processing step
var dirInput;
if (param.step == 'classification') {
    dirInput = param.dirPath.pathClassificationInfraPreAct.slice(0, -1);
} else if (param.step == 'filters') {
    dirInput = param.dirPath.pathClassificationInfraActFilter.slice(0, -1);
}

// Load classification
var classification = ee.ImageCollection(dirInput)
    .filterMetadata('region', 'equals', Number(param.code_region))
    .filterMetadata('version', 'equals', param.version_input.toString());

if (classification.size().getInfo() > 0) {
    classification = classification.mosaic();
} else {
    print('Error: Could not find classification image');
}

var years = ee.List.sequence(param.period[0], param.period[1]).getInfo();

var bandNames = ee.List(
    years.map(function(year) {
        return 'classification_' + String(year);
    })
);

// Add connected pixel bands
var imageFilledConnected = classification.addBands(
    classification
        .connectedPixelCount(100, param.eightConnected)
        .rename(bandNames.map(function(band) {
            return ee.String(band).cat('_connected');
        }))
);

print('Image with connected pixel bands:', imageFilledConnected);
classification = imageFilledConnected;

// Apply spatial filter for the first year (1985)
var firstYear = years[0];
var mode_1985 = classification.select('classification_' + firstYear)
    .focal_mode(1, 'square', 'pixels');
mode_1985 = mode_1985.mask(
    classification.select('classification_' + firstYear + '_connected')
        .lte(param.min_connect_pixel)
);
var filteredResult = classification.select('classification_' + firstYear).blend(mode_1985);

// Apply spatial filter for the remaining years
var remainingYears = ee.List.sequence(years[1], years[years.length - 1]).getInfo();

for (var i_year = 0; i_year < remainingYears.length; i_year++) {
    var currentYear = remainingYears[i_year];
    var mode = classification.select('classification_' + currentYear)
        .focal_mode(1, 'square', 'pixels');
    mode = mode.mask(
        classification.select('classification_' + currentYear + '_connected')
            .lte(param.min_connect_pixel)
    );
    var filteredYear = classification.select('classification_' + currentYear).blend(mode);
    filteredResult = filteredResult.addBands(filteredYear);
}

// Add metadata properties
filteredResult = filteredResult.select(bandNames)
    .updateMask(regionRaster)
    .set('region', param.code_region)
    .set('country', param.country)
    .set('version', param.version_output.toString())
    .set('description', 'spatial filter')
    .set('step', 'S04-5');

print('Spatial Filter Result:', filteredResult);

/**
 * Visualization
 */
param.yearsPreview.forEach(function(year) {
    var vis = {
        'bands': 'classification_' + year,
        'min': 0,
        'max': palettes.length - 1,
        'palette': palettes
    };
    
    var yearMosaic = mosaic.filter(ee.Filter.eq('year', year));
    if (year == 2022 || year == 2023 || year == 2024) {
        yearMosaic = yearMosaic.filterMetadata('satellite', 'equals', 'l8');
    } else if (year == 2025) {
        yearMosaic = mosaic.filter(ee.Filter.eq('year', 2024));
        yearMosaic = yearMosaic.filterMetadata('satellite', 'equals', 'l9');
    }
    yearMosaic = yearMosaic.mosaic().updateMask(regionRaster);
    
    Map.addLayer(yearMosaic, {
        'bands': ['swir1_median', 'nir_median', 'red_median'],
        'gain': [0.08, 0.06, 0.08],
        'gamma': 0.65
    }, 'Mosaic-' + year, false);
    
    Map.addLayer(classification.reproject('EPSG:4326', null, 30), vis, 'Original ' + year, false);
    Map.addLayer(filteredResult.reproject('EPSG:4326', null, 30), vis, 'Spatial Filter ' + year, false);
});

// Export image to asset
Export.image.toAsset({
    'image': filteredResult.byte(),
    'description': outputPrefix,
    'assetId': dirOut + '/' + outputPrefix,
    'pyramidingPolicy': {
        '.default': 'mode'
    },
    'region': region.geometry().bounds(),
    'scale': 30,
    'maxPixels': 1e13
});

// Plot graphs if enabled
if (param.plot.plotGraph) {
    var previousCollection = ee.Image('projects/mapbiomas-ecuador/assets/MAPBIOMAS-LULC/COLECCION2/INTEGRACION/integracion-nacional/ECUADOR-COL2-21');
    
    print('Note: The following graphs are reference only.',
          'To generate them, Landsat data was resampled from 30m to 250m,',
          'so they should be used with caution');
    
    var graphYears = years;
    
    // Original classification graph
    print('Graph - Infrastructure - Original - Class ' + param.plot.classGraph,
        ui.Chart.image.regions({
            image: classification.select(bandNames)
                .eq(param.plot.classGraph)
                .multiply(6.25)
                .updateMask(regionRaster),
            regions: region.geometry().bounds(),
            reducer: ee.Reducer.sum(),
            scale: 250,
            seriesProperty: 'system:id',
            xLabels: graphYears
        })
        .setChartType('LineChart')
        .setOptions({
            title: 'Class ' + param.plot.classGraph + ' - Original (resampled to 250m)',
            hAxis: {
                title: 'Period',
                titleTextStyle: {italic: false, bold: true},
            },
            vAxis: {
                title: 'Area (ha)',
                titleTextStyle: {italic: false, bold: true}
            },
            colors: [palettes[param.plot.classGraph]],
            lineSize: 2
        })
    );
    
    // Filtered classification graph
    print('Graph - Infrastructure - Filtered - Class ' + param.plot.classGraph,
        ui.Chart.image.regions({
            image: filteredResult.eq(param.plot.classGraph)
                .multiply(6.25)
                .updateMask(regionRaster),
            regions: region.geometry().bounds(),
            reducer: ee.Reducer.sum(),
            scale: 250,
            seriesProperty: 'system:id',
            xLabels: graphYears
        })
        .setChartType('LineChart')
        .setOptions({
            title: 'Class ' + param.plot.classGraph + ' - Filtered (resampled to 250m)',
            hAxis: {
                title: 'Period',
                titleTextStyle: {italic: false, bold: true},
            },
            vAxis: {
                title: 'Area (ha)',
                titleTextStyle: {italic: false, bold: true}
            },
            colors: [palettes[param.plot.classGraph]],
            lineSize: 2
        })
    );
    
    // Previous collection graph
    print('Graph - Infrastructure - Previous Collection - Class ' + param.plot.classGraph,
        ui.Chart.image.regions({
            image: previousCollection.eq(param.plot.classGraph)
                .multiply(6.25)
                .updateMask(regionRaster),
            regions: region.geometry().bounds(),
            reducer: ee.Reducer.sum(),
            scale: 250,
            seriesProperty: 'system:id',
            xLabels: ee.List.sequence(1985, 2023).getInfo()
        })
        .setChartType('LineChart')
        .setOptions({
            title: 'Class ' + param.plot.classGraph + ' - Previous Collection (resampled to 250m)',
            hAxis: {
                title: 'Period',
                titleTextStyle: {italic: false, bold: true},
            },
            vAxis: {
                title: 'Area (ha)',
                titleTextStyle: {italic: false, bold: true}
            },
            colors: [palettes[param.plot.classGraph]],
            lineSize: 2
        })
    );
}