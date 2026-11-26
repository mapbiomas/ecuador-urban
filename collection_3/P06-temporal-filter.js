/**
 * @name
 *      P06-temporal-filter.js
 * 
 * @description
 *      Script that performs temporal filtering for infrastructure data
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
    exclusion: {                   // Indicate classes and years to exclude in filter
      classes: [],                 // List of classes to exclude in all years
      years: [],                   // List of years to exclude with all classes
    },
    plot: {
      plotGraph: true,             // true to print graph, false to not print
      classGraph: 24,              // Class to plot in console (both original and filtered)
    },
    dirPath: require('users/mapbiomasecuador/LULC:COLECCION3/05-modules/CollectionDirectories.js').paths,
}
 
//---------------------EXECUTION PRIORITY ORDER-----------------------
// Example: if sequence is FF NV FF NV FF NV FF = FF FF FF FF FF FF FF
// Priority for keeping a class will be the class to be passed first
var exec_order_first = [27];      // Filter for first year
var exec_order_last =  [24];      // Filter for last year
var exec_order_middle = [24];     // Filter for intermediate years

//---------------------------LOAD PATHS-----------------------------------
 
var dirOut = param.dirPath.pathClassificationInfraActFilter.slice(0,-1);
var assetMosaic = [param.dirPath.mosaicPacificoAct, param.dirPath.mosaicRaisgAct];
var assetRegions = param.dirPath.pathRegClassInfraAct;

var region = ee.FeatureCollection(assetRegions)
    .filterMetadata('id_regionC', 'equals', param.code_region);
Map.addLayer(region.style({ fillColor: "FF000000", color: "FF0000"}), {}, 'Region');

var setVersion = function(item) { return item.set('version', 1); };
var regionRaster = region
    .map(setVersion)
    .reduceToImage(['version'], ee.Reducer.first());
                      
var outputPrefix = param.country + '-' + param.code_region + '-';

//*************************************************************
// Do not Change from these lines
//*************************************************************

var palettes = require('users/mapbiomas/modules:Palettes.js').get('classification2');

var mosaic = ee.ImageCollection(assetMosaic[0])
    .merge(ee.ImageCollection(assetMosaic[1]))
    .filter(ee.Filter.bounds(region))
    .select(['swir1_median', 'nir_median', 'red_median']);

var dirInput;
if(param.step == 'classification'){
    dirInput = param.dirPath.pathClassificationInfraPreAct.slice(0,-1);
} else if(param.step == 'filters'){
    dirInput = param.dirPath.pathClassificationInfraActFilter.slice(0,-1); 
}

var classification_TD = ee.ImageCollection(dirInput)
    .filterMetadata('region', 'equals', Number(param.code_region))
    .filterMetadata('version', 'equals', param.version_input.toString());
                      
if(classification_TD.size().getInfo() > 0){
    classification_TD = classification_TD.mosaic();
} else {
    print('Error: Could not find classification image');
}

var years = ee.List.sequence(param.period[0], param.period[1]).getInfo();

var bandNames = ee.List(
    years.map(function(year) {
        return 'classification_' + String(year);
    })
);

var bandNamesExclude = ee.List(
    param.exclusion.years.map(function(year) {
        return 'classification_' + String(year);
    })
);

// Generate histogram dictionary of [bandNames, image.bandNames()]
var bandsOccurrence = ee.Dictionary(
    bandNames.cat(classification_TD.bandNames())
        .reduce(ee.Reducer.frequencyHistogram())
);

var bandsDictionary = bandsOccurrence.map(function(key, value) {
    return ee.Image(
        ee.Algorithms.If(
            ee.Number(value).eq(2),
            classification_TD.select([key]).byte(),
            ee.Image().rename([key]).byte().updateMask(classification_TD.select(0))
        )
    );
});

// Convert dictionary to image
var imageAllBands = ee.Image(
    bandNames.iterate(function(band, image) {
        return ee.Image(image).addBands(bandsDictionary.get(ee.String(band)));
    }, ee.Image().select())
);

classification_TD = imageAllBands;

// Insert pixel 27 instead of mask
var classif = ee.Image();

bandNames.getInfo().forEach(function(bandNames) {
    var image = classification_TD.select(bandNames);
    var band0 = ee.Image(27).updateMask(regionRaster);
    band0 = band0.where(image.gte(0), image);
    classif = classif.addBands(band0.rename(bandNames));
});

classification_TD = classif.select(bandNames);
print('Classification_TD', classification_TD);

// Define temporal filter functions
var mask3 = function(value, year, image) {
    var mask = image.select('classification_' + (parseInt(year) - 1)).eq(value)
        .and(image.select('classification_' + year).neq(value))
        .and(image.select('classification_' + (parseInt(year) + 1)).eq(value));
    var modifiedImage = image.select('classification_' + year)
        .mask(mask.eq(1)).where(mask.eq(1), value);
    var outputImage = image.select('classification_' + year).blend(modifiedImage);
    return outputImage;
};

var mask4 = function(value, year, image) {
    var mask = image.select('classification_' + (parseInt(year) - 1)).eq(value)
        .and(image.select('classification_' + year).neq(value))
        .and(image.select('classification_' + (parseInt(year) + 1)).neq(value))
        .and(image.select('classification_' + (parseInt(year) + 2)).eq(value));
    var modifiedImg = image.select('classification_' + year).mask(mask.eq(1)).where(mask.eq(1), value);
    var modifiedImg1 = image.select('classification_' + (parseInt(year) + 1)).mask(mask.eq(1)).where(mask.eq(1), value);
    var outputImage = image.select('classification_' + year).blend(modifiedImg).blend(modifiedImg1);
    return outputImage;
};

var mask5 = function(value, year, image) {
    var mask = image.select('classification_' + (parseInt(year) - 1)).eq(value)
        .and(image.select('classification_' + year).neq(value))
        .and(image.select('classification_' + (parseInt(year) + 1)).neq(value))
        .and(image.select('classification_' + (parseInt(year) + 2)).neq(value))
        .and(image.select('classification_' + (parseInt(year) + 3)).eq(value));
    var modifiedImg = image.select('classification_' + year).mask(mask.eq(1)).where(mask.eq(1), value);
    var modifiedImg1 = image.select('classification_' + (parseInt(year) + 1)).mask(mask.eq(1)).where(mask.eq(1), value);
    var modifiedImg2 = image.select('classification_' + (parseInt(year) + 2)).mask(mask.eq(1)).where(mask.eq(1), value);
    var outputImage = image.select('classification_' + year).blend(modifiedImg).blend(modifiedImg1).blend(modifiedImg2);
    return outputImage;
};

var years3 = ee.List.sequence(param.period[0] + 1, param.period[1] - 1).getInfo();
var years4 = ee.List.sequence(param.period[0] + 1, param.period[1] - 2).getInfo();
var years5 = ee.List.sequence(param.period[0] + 1, param.period[1] - 3).getInfo();
var numYears = years.length - 1;

var getBand = function(index) {
    return 'classification_' + (index);
};

var window5years = function(image, value) {
    var outputImage = image.select('classification_' + param.period[0]);
    for (var i_ano = 0; i_ano < years5.length; i_ano++) {
        var year = years5[i_ano];
        outputImage = outputImage.addBands(mask5(value, year, image));
    }
    outputImage = outputImage.addBands(image.select('classification_' + (param.period[1] - 2)));
    outputImage = outputImage.addBands(image.select('classification_' + (param.period[1] - 1)));
    outputImage = outputImage.addBands(image.select('classification_' + param.period[1]));
    return outputImage;
};

var window4years = function(image, value) {
    var outputImage = image.select('classification_' + param.period[0]);
    for (var i_ano = 0; i_ano < years4.length; i_ano++) {
        var year = years4[i_ano];
        outputImage = outputImage.addBands(mask4(value, year, image));
    }
    outputImage = outputImage.addBands(image.select('classification_' + (param.period[1] - 1)));
    outputImage = outputImage.addBands(image.select('classification_' + param.period[1]));
    return outputImage;
};

var window3years = function(image, value) {
    var outputImage = image.select('classification_' + param.period[0]);
    for (var i_ano = 0; i_ano < years3.length; i_ano++) {
        var year = years3[i_ano];
        outputImage = outputImage.addBands(mask3(value, year, image));
    }
    outputImage = outputImage.addBands(image.select('classification_' + param.period[1]));
    return outputImage;
};

var filtered = classification_TD;

var mask3first = function(value, image) {
    var mask = image.select('classification_' + param.period[0]).neq(value)
        .and(image.select('classification_' + (param.period[0] + 1)).eq(value))
        .and(image.select('classification_' + (param.period[0] + 2)).eq(value));
    var modifiedImg = image.select('classification_' + param.period[0])
        .mask(mask.eq(1)).where(mask.eq(1), value);
    var outputImage = image.select('classification_' + param.period[0]).blend(modifiedImg);
    var bands = [];
    years.forEach(function(y) { bands.push('classification_' + y); });
    outputImage = image.select(bands);
    outputImage = outputImage.addBands(
        image.select('classification_' + param.period[0]).blend(modifiedImg),
        ['classification_' + param.period[0]], true
    );
    return outputImage;
};

var mask3last = function(value, image) {
    var mask = image.select('classification_' + (param.period[1] - 2)).eq(value)
        .and(image.select('classification_' + (param.period[1] - 1)).eq(value))
        .and(image.select('classification_' + param.period[1]).neq(value));
    var modifiedImg = image.select('classification_' + param.period[1])
        .mask(mask.eq(1)).where(mask.eq(1), value);
    var bands = [];
    years.forEach(function(y) { bands.push('classification_' + y); });
    var outputImage = image.select(bands);
    outputImage = outputImage.addBands(
        image.select('classification_' + param.period[1]).blend(modifiedImg),
        ['classification_' + param.period[1]], true
    );
    return outputImage;
};

// Apply filters according to execution order
for (var i_class = 0; i_class < exec_order_first.length; i_class++) {
    var classId = exec_order_first[i_class];
    filtered = mask3first(classId, filtered);
}

for (var i_class = 0; i_class < exec_order_last.length; i_class++) {
    var classId = exec_order_last[i_class];
    filtered = mask3last(classId, filtered);
}

for (var i_class = 0; i_class < exec_order_middle.length; i_class++) {
    var classId = exec_order_middle[i_class];
    filtered = window3years(filtered, classId);
}

for (var i_class = 0; i_class < exec_order_middle.length; i_class++) {
    var classId = exec_order_middle[i_class];
    filtered = window4years(filtered, classId);
    filtered = window5years(filtered, classId);
}

for (var i_class = 0; i_class < exec_order_middle.length; i_class++) {
    var classId = exec_order_middle[i_class];
    filtered = window3years(filtered, classId);
}

// Rebuild classification with masks
var classifFiltered = ee.Image();

bandNames.getInfo().forEach(function(bandNames) {
    var image = filtered.select(bandNames);
    var band0 = image.updateMask(image.unmask().gt(0));
    classifFiltered = classifFiltered.addBands(band0.rename(bandNames));
});

var classif_FT = classifFiltered.select(bandNames);

// Exclude classes
if(param.exclusion.classes.length > 0){
    var classifi = ee.List([]);
    param.exclusion.classes.forEach(function(classId) {
        var classifCode = classif_FT.eq(classId).selfMask();
        classifi = classifi.add(classif_FT.updateMask(classifCode).selfMask());
    });
    classifi = ee.ImageCollection(classifi);
    classifi = classifi.max();
    Map.addLayer(classifi, {}, 'Excluded classes');
    classif_FT = classif_FT.blend(classifi);
    print('Classes excluded in temporal filter:', param.exclusion.classes);
}

// Exclude years
if(param.exclusion.years.length > 0){
    var yearExclude = classif_FT.select(bandNamesExclude);
    classif_FT = classif_FT.addBands(yearExclude, null, true);
    print('Years excluded in temporal filter:', param.exclusion.years);
}

filtered = classif_FT.select(bandNames)
    .updateMask(regionRaster);

// Visualization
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
    
    Map.addLayer(classification_TD, vis, 'Original ' + year, false);
    Map.addLayer(filtered, vis, 'Filtered ' + year, false);
});

// Set metadata
filtered = filtered
    .set('region', param.code_region)
    .set('country', param.country)
    .set('version', param.version_output.toString())
    .set('description', 'temporal filter')
    .set('step', 'P071');

print('Output image', filtered);

// Export
Export.image.toAsset({
    'image': filtered.byte(),
    'description': outputPrefix + param.version_output,
    'assetId': dirOut + '/' + outputPrefix + param.version_output,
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
    
    print('Graph - Infrastructure - Original - Class ' + param.plot.classGraph,
        ui.Chart.image.regions({
            image: classification_TD.eq(param.plot.classGraph).multiply(6.25).selfMask(),
            regions: region.geometry().bounds(),
            reducer: ee.Reducer.sum(),
            scale: 250,
            seriesProperty: 'system:id',
            xLabels: bands
        })
        .setChartType('LineChart')
        .setOptions({
            title: 'Class ' + param.plot.classGraph + ' - Original (resampled to 250m)',
            hAxis: { title: 'Period', titleTextStyle: { italic: false, bold: true } },
            vAxis: { title: 'Area (ha)', titleTextStyle: { italic: false, bold: true } },
            colors: [palettes[param.plot.classGraph]],
            lineSize: 2
        })
    );
    
    print('Graph - Infrastructure - Filtered - Class ' + param.plot.classGraph,
        ui.Chart.image.regions({
            image: filtered.eq(param.plot.classGraph).multiply(6.25).selfMask(),
            regions: region.geometry().bounds(),
            reducer: ee.Reducer.sum(),
            scale: 250,
            seriesProperty: 'system:id',
            xLabels: bands
        })
        .setChartType('LineChart')
        .setOptions({
            title: 'Class ' + param.plot.classGraph + ' - Filtered (resampled to 250m)',
            hAxis: { title: 'Period', titleTextStyle: { italic: false, bold: true } },
            vAxis: { title: 'Area (ha)', titleTextStyle: { italic: false, bold: true } },
            colors: [palettes[param.plot.classGraph]],
            lineSize: 2
        })
    );
    
    print('Graph - Infrastructure - Previous Collection - Class ' + param.plot.classGraph,
        ui.Chart.image.regions({
            image: colAnt.eq(param.plot.classGraph).multiply(6.25).selfMask(),
            regions: region.geometry().bounds(),
            reducer: ee.Reducer.sum(),
            scale: 250,
            seriesProperty: 'system:id',
            xLabels: ee.List.sequence(1985, 2023).getInfo()
        })
        .setChartType('LineChart')
        .setOptions({
            title: 'Class ' + param.plot.classGraph + ' - Previous Collection (resampled to 250m)',
            hAxis: { title: 'Period', titleTextStyle: { italic: false, bold: true } },
            vAxis: { title: 'Area (ha)', titleTextStyle: { italic: false, bold: true } },
            colors: [palettes[param.plot.classGraph]],
            lineSize: 2
        })
    );
}