/**
 * @name
 *      P01-urban-reference.js
 * 
 * @description
 *      Script that generates mapping areas for the Infrastructure cross-cutting theme
 *      for both RAISG and Non-RAISG regions. The following aspects should be considered:
 *      1. Classification regions are different from the General Map
 *      2. For Pacific regions, classification must be done by periods
 * 
 * @authors
 *      Mapbiomas Ecuador Team
 *
 * @version
 *      1.0.0
 *
 * @Date
 *      01/27/2025
 *      04/15/2025 Modified by Fabricio Garces
 */

// COMPARISON OF URBAN REFERENCES AND ACCUMULATED DATA

var param = {
       country: 'ECUADOR',
       region: 40201,
       BUFFER: 60,
       referenceAcc: 
          [ 
          // Select references to accumulate
            // "Ref1_stable_pixel_of_urban_ColAnt",
            "Ref2_accumulated_of_urban_ColAnt",
            // "Ref3_ESRI_Built_Area",
            "Ref4_ESA_WorldCover_project_2020_Built_up",
            // "Ref5_World Settlement Footprint 2015",
            "Ref6_World Settlement Footprint 2019",
            "Ref7_World Settlement Footprint Evolution 1985-2015",
            // "Ref8_High_resolution_population_density_map_CIESIN_Facebook",
            // "Ref9_Global_land_cover_and_land_use_2019",
            // 'Ref10_Global_land_cover_and_land_use_2020',
            // 'Ref11_MAATE_90',
            // 'Ref12_MAATE_00',
            // 'Ref13_MAATE_08',
            // 'Ref14_MAATE_14_22'
          ],
        spatialFilter: { // OPTIONAL
          use: true,
          minConnectedPixels: 10,  // Minimum connected pixels to keep
        },
        proportionalAreaBuffer: { // OPTIONAL
          use: true,   // If FALSE, applies a BUFFER of xx meters (defined in line 8)
                      // If TRUE, applies a BUFFER of xx meters (defined in line 8) only in
                      // areas where accumulated urban pixels exist, defined in the following line
          threshold: 500, // Number of accumulated urban pixels threshold
          lowerBuffer: 60
        },
        // Activate for Pacific regions where classification must be done by periods
        period: {
          use: false,
          period: 'p2'
        //   //p1: 1985-1990
        //   //p2: 1991-2000
        //   //p3: 2001-2008
        //   //p4: 2009-2023
        },
        version: 999,
        exportToDrive: false,
        tileScale: 4,
        mosaics: {
          addMosaic: true,
          yearsPreview: [
            //  1985, 1986, 1987, 
            //  1988, 1989, 1990,
              // 1991, 1992, 1993, 
              // 1994, 1995, 1996, 
              // 1997, 1998, 1999, 2000,
            //  2001, 2002, 2003, 2004, 
            2005, 2006, 2007, 2008,
            //  2009, 2010, 2011, 2012, 
            //  2013, 2014, 2015, 2016, 
            //  2017, 2018, 2019, 2020,
            // 2021, 2022, 2023
            2024
            ],
          addPlanet: false,
          dates: [
            ['January', 2022 + '-01-01', 2022 + '-01-31'],
            ['February', 2022 + '-02-01', 2022 + '-02-28'],
            ['March', 2022 + '-03-01', 2022 + '-03-31'],
          //  ['April', 2022 + '-04-01', 2022 + '-04-30'],
          //  ['May', 2022 + '-05-01', 2022 + '-05-31'],
          //  ['June', 2022 + '-11-01', 2022 + '-11-30'],
            ['July', 2022 + '-07-01', 2022 + '-07-31'],
          //  ['August', 2022 + '-08-01', 2022 + '-08-31'],
          //  ['September', 2022 + '-09-01', 2022 + '-09-30'],
          //  ['October', 2022 + '-10-01', 2022 + '-10-31'],
          //  ['November', 2022 + '-11-01', 2022 + '-11-30'],
            ['December', 2022 + '-12-01', 2022 + '-12-31'],
            ['December', 2021 + '-12-01', 2021 + '-12-31'],
          ]
        }
};

// Directory module
var paths = require('users/mapbiomasecuador/LULC:COLECCION3/05-modules/CollectionDirectories.js').paths;

// RAISG countries asset path
var assetCountries = paths.pathCountriesAct;

// Ecuador raster asset path
var assetCountriesRaster = paths.pathEcuadorRasterAct;

// Classification regions vector path
var assetRegionClassVector = paths.pathRegClassInfraAct;

// Conditional for period inclusion
var namePath;
if(param.period.use){
  // Function to add version and period parameters
  var setVersion = function(item) {
    item = item.set('version', param.version).set('period', param.period);
    return item;
  };
  namePath = 'URBAN-' + 'REF-ACCUM' + '-' + param.country + '-' + param.region + '-' + param.period.period + '-' + param.version;
} else {
  var setVersion = function(item) { return item.set('version', 1); };
  namePath = 'URBAN-' + 'REF-ACCUM' + '-' + param.country + '-' + param.region + '-' + param.version;
}

// Load classification regions and filter by country
var selectedRegion = ee.FeatureCollection(assetRegionClassVector).filter(ee.Filter.eq('pais', 'Ecuador'));
Map.addLayer(selectedRegion, {}, 'Urban Classification Regions', false);
selectedRegion = selectedRegion.filter(ee.Filter.eq('id_regionC', param.region));
Map.addLayer(selectedRegion, {}, 'Selected Classification Region', true);
// Region mask
var regionMask = selectedRegion
      .map(setVersion)
      .reduceToImage(['version'], ee.Reducer.first());

// Color palette module
var palette = require('users/mapbiomas/modules:Palettes.js').get('classification6');

// Visualization parameters
var vis = { min: 0, max: 49, palette: palette };

// ESA World Cover
var esa_lc = ee.ImageCollection("ESA/WorldCover/v100");

// ESRI Land Cover
var esri_lc = ee.ImageCollection("projects/sat-io/open-datasets/landcover/ESRI_Global-LULC_10m");

// World Settlement Footprint datasets
var wsf2015 = ee.ImageCollection("projects/sat-io/open-datasets/WSF/WSF_2015"),
    wsf2019 = ee.ImageCollection("projects/sat-io/open-datasets/WSF/WSF_2019"),
    wsf_evo = ee.ImageCollection("projects/sat-io/open-datasets/WSF/WSF_EVO");

// High Resolution Settlement Layer (CIESIN) - Facebook
var HRSL = ee.ImageCollection("projects/sat-io/open-datasets/hrsl/hrslpop");

// Homologated datasets
var esa_lc_MB = esa_lc.first().eq(50).multiply(24).selfMask();
var esri_lc_MB = esri_lc.mosaic().eq(7).multiply(24).selfMask();

// Global land cover and land use datasets
var GLCmap2019map = ee.ImageCollection('projects/glad/GLCmap2019').mosaic();
var GLCmap2020map = ee.Image('projects/glad/GLCLU2020/LCLUC_2020');

// Stable and accumulated urban pixels from previous collection
var integration = ee.Image(paths.integrationPublicColAnt);
var urban = integration.eq(24);
var accumulatedUrban = urban.reduce('max').multiply(24).selfMask();
var stableUrban = urban.reduce('min').multiply(24).selfMask();

// MAATE reference datasets
var Ref11_MAATE_90 = ee.Image('projects/mapbiomas-ecuador/assets/AUXILIAR-DATA/RASTER/Ref10_MAATE_90');
var Ref12_MAATE_00 = ee.Image('projects/mapbiomas-ecuador/assets/AUXILIAR-DATA/RASTER/Ref11_MAATE_00');
var Ref13_MAATE_08 = ee.Image('projects/mapbiomas-ecuador/assets/AUXILIAR-DATA/RASTER/Ref12_MAATE_08');
var Ref14_MAATE_14_22 = ee.Image('projects/mapbiomas-ecuador/assets/AUXILIAR-DATA/RASTER/Ref13_MAATE_14_22');

/**
 * Load and display mosaics
 */

// Load mosaics
if (param.mosaics.addMosaic){
  var mosaics = ee.ImageCollection(paths.mosaicPacificoAct)
                .merge(ee.ImageCollection(paths.mosaicRaisgAct)).filter(ee.Filter.and(
    ee.Filter.eq('country', 'ECUADOR'),
    ee.Filter.inList('year', param.mosaics.yearsPreview)
    )
  ).filterBounds(selectedRegion);
  
  for (var pY in param.mosaics.yearsPreview) {
    var year = param.mosaics.yearsPreview[pY];
    var mosaic = mosaics.filter(ee.Filter.eq('year', year)).mosaic().clip(selectedRegion);
    Map.addLayer(mosaic,
    {
      bands: ['swir1_median', 'nir_median', 'red_median'],
      gain: [0.08, 0.06, 0.2]
    },
    'Mosaic ' + year, false);
  }
}

// Load Planet imagery
if (param.mosaics.addPlanet){
  var nicfi = ee.ImageCollection('projects/planet-nicfi/assets/basemaps/americas').filterBounds(selectedRegion);
  var visPlanet = {"bands":["R","G","B"],"min":350,"max":3000,"gamma":2.25};
  var dates = param.mosaics.dates;
  dates.forEach(function(date) {
      print(date);
      var basemap = nicfi.filter(ee.Filter.date(date[1], date[2])).first();
      Map.addLayer(basemap.clip(selectedRegion), visPlanet, 'PLANET ' + date[0] + ' ' + date[1], false);
  });
}

/**
 * Display reference layers
 */

// MAATE references
Map.addLayer(Ref14_MAATE_14_22, vis, 'Ref14_MAATE_14_22', false);
Map.addLayer(Ref13_MAATE_08, vis, 'Ref13_MAATE_08', false);
Map.addLayer(Ref12_MAATE_00, vis, 'Ref12_MAATE_00', false);
Map.addLayer(Ref11_MAATE_90, vis, 'Ref11_MAATE_90', false);

// Global land cover visualization
var visParamMap = {min:0,max:255,palette:['FEFECC','FDFDC8','FCFCC4','FAFAC0','F9F9BC','F7F7B8','F6F6B4','F4F4B0','F2F2AC','F1F1A8','EFEFA4',
'EEEEA1','ECEC9D','EBEB99','E9E995','E8E891','E6E68D','E5E589','E3E385','E2E281','E0E07D','DFDF7A','DDDD76','DBDB72','DADA6E','D8D86A','D5D564',
'D4D460','D2D25C','D1D158','CFCF54','CDCD50','CCCC4D','CACA49','C9C945','C7C741','C6C63D','C4C439','C3C335','C1C131','C0C02D','BEBE29','BDBD26',
'BBBB22','BABA1E','B8B81A','B6B616','B5B512','B3B30E','B2B20A','B0B006','609C60','5E9A5E','5C985C','5A965A','589458','569256','549054','528E52',
'508C50','4E8A4E','4C884C','4A864A','488448','468246','448044','427E42','407C40','3E7A3E','3C783C','3A763A','387438','367236','347034','326E32',
'316D31','2F6C2F','2C6A2C','296829','276627','246524','216321','1E611E','1B5E1B','175B17','145A14','115811','0E560E','0B540B','095309','065106',
'033303','FFABFF','FFA5FF','FF9EFF','FF98FF','FF91FF','FF8AFF','FF83FF','FF7DFF','FF76FF','FF6FFF','FF68FF','FF62FF','FF5AFF','FF53FF','FF4CFF',
'FF45FF','FF3EFF','FF38FF','FF31FF','FF2AFF','FF23FF','FF1CFF','FF16FF','FF0FFF','FF0000','000000','000000','000000','BFC0C0','BCBFC0','B8BEC2',
'B4BCC3','B1BBC4','ADBAC5','A9B9C6','A6B8C7','A2B7C9','9EB6CA','9AB5CB','97B4CC','93B2CD','90B2CE','8DB0CF','89AFD0','85AED1','82ADD3','7EACD4',
'7AABD5','77AAD6','73A9D7','70A8D8','6CA7D9','68A5DA','64A3DC','60A2DD','5CA0DE','589FDF','559EE0','519DE1','4E9CE2','4A9BE3','469AE4','4399E6',
'3F98E7','3B97E8','3895E9','3494EA','3193EB','2E92EC','2A91ED','2690EE','238FF0','1F8EF1','1C8DF2','188CF3','148BF4','118AF5','0D88F6','0986F7',
'9DC7C7','99C5C5','95C3C3','90C1C1','8CBFBF','87BDBD','83BBBB','7FB9B9','7AB7B7','76B5B5','72B3B3','6DB1B1','67AEAE','62ABAB','5EA9A9','5AA7A7',
'55A5A5','51A3A3','4DA1A1','489F9F','449D9D','3F9B9B','3A9999','369797','327C7C','327A7B','31787A','317678','307477','2F7275','2F7074','2F6E73',
'2C6A6F','2B696E','2B676D','2B656C','2A636A','296169','295F67','285D66','275B65','8C7BF0','8B77EF','8B74EF','8A71EE','8A6DEE','896AED','8967ED',
'8864EC','8861EC','875DEB','875AEB','8657EA','8351E7','834EE7','824BE6','8248E6','8144E5','8141E5','803EE4','803BE4','7F38E3','7F34E3','7E31E2',
'7D2EE1','C80000','000000','000000','000000','00F4F4','00E8E8','00DDDD','00D0D0','00C5C5','00B7B7','00ACAC','009F9F','009494','008888','00007D',
'FFFFFF','FF7D00','000000','000032','010101']};

Map.addLayer(GLCmap2020map.eq(250).selfMask(), visParamMap, 'Ref10_Global_land_cover_and_land_use_2020', false);
Map.addLayer(GLCmap2019map.updateMask(GLCmap2019map.gt(240).and(GLCmap2019map.lte(249))), visParamMap, 'Ref9_Global_land_cover_and_land_use_2019', false);

// HRSL Population density
var HRSLimage = HRSL.median();
var rgbVis = {palette: require('users/gena/packages:palettes').colorbrewer.Reds[9]};
Map.addLayer(HRSLimage, rgbVis, 'Ref8_High_resolution_population_density_map_CIESIN_Facebook', false);

// World Settlement Footprint
var wfs_evo_palette = ['#1a9850', '#66bd63', '#a6d96a', '#d9ef8b', '#ffffbf', '#fee08b', '#fdae61', '#f46d43', '#d73027'];
Map.addLayer(wsf_evo.mosaic(), {'min':1985, 'max':2015, 'palette': wfs_evo_palette}, 'Ref7_World Settlement Footprint Evolution 1985-2015', false);
Map.addLayer(wsf2019.mosaic(), {'min':255, 'max':255}, 'Ref6_World Settlement Footprint 2019', false);
Map.addLayer(wsf2015.mosaic(), {'min':255, 'max':255}, 'Ref5_World Settlement Footprint 2015', false);

// ESA and ESRI Land Cover
Map.addLayer(esa_lc_MB, vis, 'Ref4_ESA_WorldCover_project_2020_Built_up', false);
Map.addLayer(esri_lc_MB, vis, 'Ref3_ESRI_Built_Area', false);

// Urban references from previous collection
Map.addLayer(accumulatedUrban, vis, 'Ref2_accumulated_of_urban_ColAnt', false);
Map.addLayer(stableUrban, vis, 'Ref1_stable_pixel_of_urban_ColAnt', false);

/**
 * Create binary images for each reference
 */
var ref_stables = ee.Image(0).where(stableUrban.selfMask(), 1).rename('Ref1_stable_pixel_of_urban_ColAnt');
var ref_accumulated = ee.Image(0).where(accumulatedUrban.selfMask(), 1).rename('Ref2_accumulated_of_urban_ColAnt');
var ref_esri_lc_MB = ee.Image(0).where(esri_lc_MB.selfMask(), 1).rename('Ref3_ESRI_Built_Area');
var ref_esa_lc_MB = ee.Image(0).where(esa_lc_MB.selfMask(), 1).rename('Ref4_ESA_WorldCover_project_2020_Built_up');
var ref_wsf2015 = ee.Image(0).where(wsf2015.mosaic().selfMask(), 1).rename('Ref5_World Settlement Footprint 2015');
var ref_wsf2019 = ee.Image(0).where(wsf2019.mosaic().selfMask(), 1).rename('Ref6_World Settlement Footprint 2019');
var ref_wsf_evo = ee.Image(0).where(wsf_evo.mosaic().selfMask(), 1).rename('Ref7_World Settlement Footprint Evolution 1985-2015');
var ref_HRSLimage = ee.Image(0).where(HRSLimage.selfMask(), 1).rename('Ref8_High_resolution_population_density_map_CIESIN_Facebook');
var ref_GLCmap2019map = ee.Image(0).where(GLCmap2019map.updateMask(GLCmap2019map.gt(240).and(GLCmap2019map.lte(249))).selfMask(), 1).rename('Ref9_Global_land_cover_and_land_use_2019');
var ref_GLCmap2020map = ee.Image(0).where(GLCmap2020map.updateMask(GLCmap2020map.eq(250)).selfMask(), 1).rename('Ref10_Global_land_cover_and_land_use_2020');
var ref_Ref10_MAATE_90 = ee.Image(0).where(Ref11_MAATE_90.selfMask(), 1).rename('Ref11_MAATE_90');
var ref_Ref11_MAATE_00 = ee.Image(0).where(Ref12_MAATE_00.selfMask(), 1).rename('Ref12_MAATE_00');
var ref_Ref12_MAATE_08 = ee.Image(0).where(Ref13_MAATE_08.selfMask(), 1).rename('Ref13_MAATE_08');
var ref_Ref13_MAATE_14_22 = ee.Image(0).where(Ref14_MAATE_14_22.selfMask(), 1).rename('Ref14_MAATE_14_22');

/**
 * Combine all reference layers
 */
var TOTAL_ACCUMULATED = ee.Image(0)
  .addBands(ref_stables)
  .addBands(ref_accumulated)
  .addBands(ref_esri_lc_MB)
  .addBands(ref_esa_lc_MB)
  .addBands(ref_wsf2019)
  .addBands(ref_wsf2015)
  .addBands(ref_HRSLimage)
  .addBands(ref_GLCmap2019map)
  .addBands(ref_GLCmap2020map)
  .addBands(ref_wsf_evo)
  .addBands(ref_Ref10_MAATE_90)
  .addBands(ref_Ref11_MAATE_00)
  .addBands(ref_Ref12_MAATE_08)
  .addBands(ref_Ref13_MAATE_14_22)
  .updateMask(regionMask);

print('Band names in accumulated image:', TOTAL_ACCUMULATED.bandNames());

// Select reference bands and sum them
var TOTAL_ACCUMULATED_sel = TOTAL_ACCUMULATED.select(param.referenceAcc).reduce('sum').selfMask();
/**
 * Display the reference area
 */
Map.addLayer(
  TOTAL_ACCUMULATED_sel.updateMask(regionMask),
  {min: 0, max: param.referenceAcc.length, palette: ['fff829','ffce45','ff920a','ff6e19','ff0000','b30000']},
  'Area with references', true
);

// Prepare image for export
var exportImage = TOTAL_ACCUMULATED_sel.gte(1).updateMask(regionMask).toUint8();
exportImage = exportImage.reproject('EPSG:4326', null, 30);

/**
 * Apply spatial filter
 */
var connectedPixels = exportImage.connectedPixelCount(1000).rename('connected');

if(param.spatialFilter.use){
  print("Scale:", connectedPixels.projection().nominalScale());
  Map.addLayer(connectedPixels, {
    "bands": ["connected"],
    "min": 1,
    "max": 100,
    "palette": ["b90000","ff0000","ffbf10","f2ff1b","23ff47","10c9ff"]
  }, 'Connected pixels', false);
  
  exportImage = exportImage.mask(
    connectedPixels.select('connected').gte(param.spatialFilter.minConnectedPixels)
  );
  Map.addLayer(exportImage, {}, 'Area with spatial filter', false);
}

/**
 * Apply proportional area buffer
 */
var finalBufferImage;

if(param.proportionalAreaBuffer.use === false){
  // Standard buffer
  var bufferResult = ee.Image(1)
    .cumulativeCost({
      source: exportImage, 
      maxDistance: param.BUFFER,
    }).lt(param.BUFFER);
  finalBufferImage = ee.Image(0).where(bufferResult.eq(1), 1).selfMask().updateMask(regionMask);
  Map.addLayer(finalBufferImage, {"palette":["#d60000"]}, 'Area to export', true);
}

if(param.proportionalAreaBuffer.use){
  // Areas above threshold get larger buffer
  var largeAreas = exportImage.mask(connectedPixels.select('connected').gte(param.proportionalAreaBuffer.threshold)).selfMask();
  var largeBuffer = ee.Image(1)
    .cumulativeCost({
      source: largeAreas, 
      maxDistance: param.BUFFER,
    }).lt(param.BUFFER);
  largeBuffer = ee.Image(0).where(largeBuffer.eq(1), 1).selfMask();
  
  // Areas below threshold get smaller buffer
  var smallAreas = exportImage.mask(connectedPixels.select('connected').lt(param.proportionalAreaBuffer.threshold)).selfMask();
  var smallBuffer = ee.Image(1)
    .cumulativeCost({
      source: smallAreas, 
      maxDistance: param.proportionalAreaBuffer.lowerBuffer,
    }).lt(param.proportionalAreaBuffer.lowerBuffer);
  smallBuffer = ee.Image(0).where(smallBuffer.eq(1), 1).selfMask();
  
  finalBufferImage = ee.Image(0)
    .where(largeBuffer, 1)
    .where(smallBuffer, 1)
    .updateMask(regionMask)
    .selfMask();
  
  Map.addLayer(finalBufferImage, {"palette":["#d60000"]}, 'Area to export', true);
}

/**
 * Export to Google Drive
 */
if(param.exportToDrive){
  Export.image.toDrive({
    image: finalBufferImage,
    description: 'ACCUMULATED_URBAN_AREAS_SEL' + '-' + param.country + '-' + param.version,
    scale: 30,
    maxPixels: 1e13,
    folder: 'EXPORT-MAPBIOMAS',
    region: selectedRegion.geometry().bounds(),
    shardSize: 1024
  });
}

/**
 * Export to Earth Engine Asset
 */
Export.image.toAsset({
  image: finalBufferImage.byte()
         .reproject('EPSG: 4326', null, 30),
  description: namePath,
  assetId: 'MAPBIOMAS-LULC/COLLECTION3/CROSS_CUTTING_THEMES/INFRAESTRUCTURE/STEP1_REGIONS/' + namePath,
  scale: 30,
  pyramidingPolicy: {
    '.default': 'mode'
  },
  maxPixels: 1e13,
  region: selectedRegion.geometry().bounds()
});