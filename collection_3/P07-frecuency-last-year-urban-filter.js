/**
 * @name
 *      P07-frequency-last-year-urban-filter.js
 * 
 * @description
 *      Script that performs frequency filtering focused on the last year
 *      for areas where infrastructure was detected
 * 
 * @author
 *      Mapbiomas Ecuador Team
 *
 * @version
 *      1.0.0
 *
 * @Date
 *      01/28/2025
 *      05/12/2025 Modified by Fabricio Garcés
 */

var param = {
    country: 'ECUADOR',            // Classification country
    code_region: 40603,            // Classification region
    yearsPreview: [2000, 2024],    // Visualization only
    period: [1985, 2024],          // Year range to process
    step: 'filters',               // classification or filters
    version_input: 9999,           // Input version 
    version_output: 9998,          // Output version 
    urbanAreaPerc: 50,             // Minimum % urban area to apply frequency filter
    perc_majority: 50,
    plot: {
        plotGraph: true,           // true to print graph, false to not print
        classGraph: 24,            // Class to plot in console (both original and filtered)
    },
    dirPath: require('users/mapbiomasecuador/LULC:COLECCION3/05-modules/CollectionDirectories.js').paths,
};

var outputPrefix = param.country + '-' + param.code_region + '-' + param.version_output;

var dirOut = param.dirPath.pathClassificationInfraActFilter.slice(0,-1);
var assetMosaic = [param.dirPath.mosaicPacificoAct, param.dirPath.mosaicRaisgAct];
var assetRegions = param.dirPath.pathRegClassInfraAct;

// Load region
var region = ee.FeatureCollection(assetRegions)
    .filterMetadata('id_regionC', 'equals', param.code_region);
Map.addLayer(region.style({ fillColor: "FF000000", color: "FF0000"}), {}, 'Region');

var setVersion = function(item) { return item.set('version', 1); };
var regionRaster = region
    .map(setVersion)
    .reduceToImage(['version'], ee.Reducer.first());

var palettes = require('users/mapbiomas/modules:Palettes.js').get('classification2');

// Load mosaics
var mosaic = ee.ImageCollection(assetMosaic[0])
    .merge(ee.ImageCollection(assetMosaic[1]))
    .filter(ee.Filter.bounds(region))
    .select(['swir1_median', 'nir_median', 'red_median']);

// Load classification based on step
var dirInput;
if(param.step == 'classification'){
    dirInput = param.dirPath.pathClassificationInfraPreAct.slice(0,-1);
} else if(param.step == 'filters'){
    dirInput = param.dirPath.pathClassificationInfraActFilter.slice(0,-1); 
}

var classification = ee.ImageCollection(dirInput)
    .filterMetadata('region', 'equals', Number(param.code_region))
    .filterMetadata('version', 'equals', param.version_input.toString());

if(classification.size().getInfo() > 0){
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

classification = classification.select(bandNames);

/**
 * Frequency filter function
 * Applies frequency-based filtering to detect persistent urban areas
 */
var frequencyFilter = function(mapbiomas) {
    // Build expression for frequency calculation
    var expression = '100*((';
    years.forEach(function(y, i) {
        expression = expression + 'b(' + i + ')+';
    });
    expression = expression + '0)/' + years.length + ')';
    print('Frequency expression:', expression);
    
    // Calculate urban frequency
    var urban = mapbiomas.eq(24).expression(expression);
    
    // Mask for areas with urban frequency above threshold
    var urbanMask = ee.Image(0).where(urban.gt(param.urbanAreaPerc), 1);
    
    // Base map for persistent urban areas
    var persistentUrban = ee.Image(0)
        .where(urbanMask.eq(1).and(urban.gt(param.perc_majority)), 24);
    
    persistentUrban = persistentUrban.updateMask(persistentUrban.neq(0));
    
    // Apply frequency filter
    var filteredClassification = mapbiomas.where(persistentUrban, persistentUrban);
    
    return filteredClassification;
};

var frequencyFiltered = frequencyFilter(classification);

/**
 * First year continuity filter
 * Identifies pixels that maintain the same class from the first year onward
 */
var firstYearSelect = bandNames.iterate(
    function(bandName, previousImage) {
        var currentImage = classification.select(ee.String(bandName));
        previousImage = ee.Image(previousImage);
        currentImage = currentImage.eq(previousImage.select(0))
            .multiply(currentImage);
        return ee.Image(previousImage).addBands(currentImage);
    },
    ee.Image(classification.select([bandNames.get(0)]))
);

firstYearSelect = ee.Image(firstYearSelect).select(bandNames);

var t0 = 1985;
var t1 = 2024;

// Function to propagate first year continuity
var firstYearContinuityClass = function(year, previousImage2) {
    var currentImage = firstYearSelect.select(ee.Number(year).subtract(t0));
    previousImage2 = ee.Image(previousImage2);
    var num = ee.Number(year).subtract(t0);
    currentImage = currentImage.where(previousImage2.select(num).eq(0), 0);
    return ee.Image(previousImage2).addBands(currentImage);
};

var firstYearContinuity = ee.Image(
    ee.List.sequence(t0, t1).iterate(firstYearContinuityClass, firstYearSelect.select(0))
).select(bandNames);

/**
 * Last year continuity filter
 * Identifies pixels that maintain the same class from the last year backward
 */
print('Band names:', bandNames);

var lastYearSelect = bandNames.iterate(
    function(bandName, previousImage) {
        var currentImage = classification.select(ee.String(bandName));
        previousImage = ee.Image(previousImage);
        currentImage = currentImage.eq(previousImage.select(0))
            .multiply(currentImage);
        return ee.Image(previousImage).addBands(currentImage);
    },
    ee.Image(classification.select([bandNames.get(39)]))
);

lastYearSelect = ee.Image(lastYearSelect).select(bandNames);

var lastYearSelectRev = lastYearSelect.select(bandNames.reverse());

// Function to propagate last year continuity
var lastYearContinuityClass = function(year, previousImage2) {
    var currentImage = lastYearSelectRev.select(ee.Number(year).subtract(t0));
    previousImage2 = ee.Image(previousImage2);
    var num = ee.Number(year).subtract(t0);
    currentImage = currentImage.where(previousImage2.select(num).eq(0), 0);
    return ee.Image(previousImage2).addBands(currentImage);
};

var lastYearContinuity = ee.Image(
    ee.List.sequence(t0, t1).iterate(lastYearContinuityClass, lastYearSelectRev.select(0))
).select(bandNames);

// Combine first and last year continuity
var continuityFirstLastYear = firstYearContinuity.selfMask();
frequencyFiltered = frequencyFiltered.blend(continuityFirstLastYear);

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
    } else if(year == 2025) {
        yearMosaic = mosaic.filter(ee.Filter.eq('year', 2024));
        yearMosaic = yearMosaic.filterMetadata('satellite', 'equals', 'l9');
    }
    yearMosaic = yearMosaic.mosaic().updateMask(regionRaster);
    
    Map.addLayer(yearMosaic, {
        'bands': ['swir1_median', 'nir_median', 'red_median'],
        'gain': [0.08, 0.06, 0.08],
        'gamma': 0.65
    }, 'Mosaic-' + year, false);
    
    Map.addLayer(classification, vis, 'Original ' + year, false);
    Map.addLayer(frequencyFiltered, vis, 'Filtered ' + year, false);
});

// Set metadata
frequencyFiltered = frequencyFiltered
    .set('region', param.code_region)
    .set('country', param.country)
    .set('version', param.version_output.toString())
    .set('description', 'frequency filter')
    .set('step', 'S04-3');

print('Original image:', classification);
print('Filtered image:', frequencyFiltered);

// Export
Export.image.toAsset({
    'image': frequencyFiltered.byte(),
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
    var colAnt = ee.Image('projects/mapbiomas-ecuador/assets/MAPBIOMAS-LULC/COLECCION2/INTEGRACION/integracion-nacional/ECUADOR-COL2-21');
    
    print('Note: The following graphs are reference only.',
          'To generate them, Landsat data was resampled from 30m to 250m,',
          'so they should be used with caution');
    
    var bands = ee.List.sequence(1985, 2024).getInfo();
    
    // Original classification graph
    print('Graph - Infrastructure - Original - Class ' + param.plot.classGraph,
        ui.Chart.image.regions({
            image: classification.eq(param.plot.classGraph).multiply(6.25).updateMask(regionRaster),
            regions: region.geometry().bounds(),
            reducer: ee.Reducer.sum(),
            scale: 250,
            seriesProperty: 'system:id',
            xLabels: bands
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
            image: frequencyFiltered.eq(param.plot.classGraph).multiply(6.25).updateMask(regionRaster),
            regions: region.geometry().bounds(),
            reducer: ee.Reducer.sum(),
            scale: 250,
            seriesProperty: 'system:id',
            xLabels: bands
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
            image: colAnt.eq(param.plot.classGraph).multiply(6.25).updateMask(regionRaster),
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