<p align="center">
  <img src="https://github.com/user-attachments/assets/da7fdaf6-597c-481a-a477-dcc8f228b86f" width="220" style="margin-right: 20px;"/>
  <img src="https://github.com/user-attachments/assets/52c8495f-1446-4b26-9025-f2393127f6e5" width="220"/>
</p>

# 🏙️ Urban Infrastructure – Cross-cutting Theme (Collection 4)

Scripts used by **MapBiomas Ecuador – Collection 4** to map **urban infrastructure** (class `24`) year by year from 1985 to 2025, with Landsat mosaics and Google Earth Engine. The result is a national map with two classes: urban (`24`) and non-urban (`27`).

## 🌎 Overview

Urban infrastructure is classified one **classification region** at a time (field `id_regionC` of the infrastructure regions asset, e.g. `40101`), and only inside an **area of interest (ROI)** built from external reference layers. Samples and classification are made by **periods**:

| Period | Years |
|---|---|
| `p1` | 1985–1990 |
| `p2` | 1991–2000 |
| `p3` | 2001–2008 |
| `p4` | 2009–2025 |

The annual classifications are stacked and corrected with four filters (gap fill, temporal, frequency and spatial), and all regions are finally integrated into the national map.

```mermaid
flowchart LR
    P01["P01<br/>Reference<br/>ROI"] --> P02["P02<br/>Training<br/>samples"]
    P01 --> P03["P03<br/>Random Forest<br/>per year"]
    P02 --> P03
    P03 --> P04["P04<br/>Stack<br/>multiband"]
    subgraph F["Filters"]
        P05["P05<br/>Gap fill"] --> P06["P06<br/>Temporal"] --> P07["P07<br/>Frequency<br/>urban"] --> P08["P08<br/>Frequency<br/>non-urban"] --> P09["P09<br/>Spatial"]
    end
    P04 --> P05
    P09 --> P10["P10<br/>Integration"]
    P10 --> M(["National map<br/>ECUADOR-INFRAESTRUCTURE-&lt;version&gt;"])
```

| Class | Value |
|---|---|
| Urban infrastructure | `24` |
| Non-urban | `27` |

## 🔍 How each step works

| Script | What it does |
|---|---|
| **P01 – Reference ROI** | Turns up to 15 reference layers (previous collection, ESRI, ESA WorldCover, World Settlement Footprint, MAATE maps, building presence...) into binary urban images and adds the chosen ones: a pixel is in the ROI if at least one layer marks it as urban. Small groups are removed and a buffer is added (60 m, or 30 m for small groups with the proportional buffer). |
| **P02 – Training samples** | Inside the ROI, builds a stable reference: urban = stable urban pixels of the previous collection; non-urban = stable non-urban pixels where no reference layer shows urban. Draws a stratified random set of points and samples the mosaic of each year of the period (Landsat 4, 5, 7 and 8, terrain and the NUACI urban index). |
| **P03 – Classification** | Random Forest (120 trees) per year, inside the ROI. Urban is kept only where its probability is at least `probabilityMap.threshold` (0.75 by default). The threshold is set by the analyst for each region: compare the **probability map** shown in the viewer with the mosaic and choose the value that best separates urban from non-urban. Water (JRC occurrence ≥ 30 %) becomes 27. Samples of other regions and polygons can be added. |
| **P04 – Stack multiband** | One image per region with a band per year. Years can also be taken from the previous collection. |
| **P05 – Gap fill** | Inside the classified area, empty values become 27. Years with **no mosaic data** become gaps and take the class of the next year (or, at the end of the series, of the previous year). Also exports a metadata image with the year used for each pixel. |
| **P06 – Temporal filter** | Removes short interruptions (1 to 3 years) and fixes the first and last years. |
| **P07 – Frequency filter (urban)** | Pixels urban in more than 50 % of the years become 24 from their first urban year onward: urban areas rarely go back to non-urban. |
| **P08 – Frequency filter (non-urban)** | Pixels non-urban in more than 50 % of the years become 27, except the final run of years with the class of the last year: only urban that lasts until the end is kept. |
| **P09 – Spatial filter** | Year by year, patches smaller than 5 pixels take the most frequent class of an 11 × 11 window. |
| **P10 – Integration** | Mosaics the final version of every region (`REGION_VERSIONS`); where regions overlap, the one listed last is kept. Everything else inside Ecuador becomes 27; pixels outside Ecuador are masked. |

**P05 in detail** (`-` = no mosaic data; metadata = year whose class was used):

```
input:     24   24    -    -   27   27    -
output:    24   24   27   27   27   27   27
metadata: 2000 2001 2004 2004 2004 2005 2005
```

**P06 in detail** (rules applied in the order of `filterExecution`):

```
24 27 24          ->  24 24 24           middle3
24 27 27 24       ->  24 24 24 24        middle4 + middle3
24 27 27 27 24    ->  24 24 24 24 24     middle5 + middle4 + middle3
24 27 27          ->  27 27 27           first3 (class 27, first year)
24 24 27          ->  24 24 24           last3 (class 24, last year)
```

**P07 in detail** (pixel urban in more than 50 % of the years):

```
input:   27 27 24 27 24 24 27 24 24 24
output:  27 27 24 24 24 24 24 24 24 24
```

**P08 in detail** (pixel non-urban in more than 50 % of the years):

```
input:   27 24 27 27 27 24 27 27 24 24
output:  27 27 27 27 27 27 27 27 24 24
```

With `minFinalRunYears` = 1 (default), the final run is always kept, even if it is only the last year; with 2, a class that appears only in the last year becomes 27.


## 📂 Scripts

| Script | Input | Output |
|---|---|---|
| [`P01-reference-roi.js`](P01-reference-roi.js) | Reference layers | `STEP01-REGIONS/URBANA-REF-ACCUM-ECUADOR-<region>[-<period>]-<v>` |
| [`P02-training-samples.js`](P02-training-samples.js) | ROI (P01), stable pixels and references, mosaics | `pathSamplesInfraAct` · `urban-<region>-ECUADOR-<period>-<v>` |
| [`P03-classification.js`](P03-classification.js) | Samples (P02), ROI (P01), mosaics | `pathClassificationInfraPreAct` · `URBAN-<region>-<year>-<v>` |
| [`P04-stack-multiband.js`](P04-stack-multiband.js) | Annual images of P03 (optional: previous collection) | `pathClassificationInfraAct` · `ECUADOR-<region>-<v>` |
| [`P05-gapfill-filter.js`](P05-gapfill-filter.js) | Output of P04, mosaics | `pathClassificationInfraActFilter` · `ECUADOR-<region>-<v>` (and `-metadata`) |
| [`P06-temporal-filter.js`](P06-temporal-filter.js) | Output of P05 | same folder |
| [`P07-frequency-filter.js`](P07-frequency-filter.js) | Output of P06 | same folder |
| [`P08-frequency-filter-non-urban.js`](P08-frequency-filter-non-urban.js) | Output of P07 | same folder |
| [`P09-spatial-filter.js`](P09-spatial-filter.js) | Output of P08 | same folder |
| [`P10-integration.js`](P10-integration.js) | Final version of every region | `.../INFRAESTRUCTURE/STEP04-INTEGRATION/ECUADOR-INFRAESTRUCTURE-<v>` |

The asset folders (`path...`) come from the module `CollectionDirectories.js`.

### Versions

Each script reads the output of the previous one by **version number**. Default chain for one region:

| Script | Reads | Writes |
|---|---|---|
| P01 | – | 999 (ROI) |
| P02 | ROI 999 | 999 (samples) |
| P03 | ROI 999, samples 999 | 998 |
| P04 | 998 | 997 |
| P05 | 997 | 996 |
| P06 | 996 | 995 |
| P07 | 995 | 994 |
| P08 | 994 | 993 |
| P09 | 993 | 992 |
| P10 | final version of each region | 1 |

P05 to P09 write to the **same folder**, so each one needs a different version number. If P01 adds the period to the ROI name (`period.use`), set `roi.withPeriod: true` in P02 and P03.

## 🚀 How to use

1. Sign in to the [GEE Code Editor](https://code.earthengine.google.com/).
2. Open the script from the repository `users/mapbiomasecuador/LULC` or paste it into a new script.
3. Set `regionId`, the period and the versions in `PARAMS`. Each parameter is documented in place.
4. Click **Run** and compare the layers **Mosaic**, **Original** and the result for the preview years. In P03, use the Inspector on the layer **Probability of urban &lt;year&gt;** over the mosaic to adjust `probabilityMap.threshold` until the classification follows the urban areas visible in the mosaic. P06 to P09 also print area charts (ha) in the console: input, result and Collection 3. They are computed at 250 m, so use them as a reference only.
5. Start the export from the **Tasks** tab.
6. For each region: run P01, then P02 and P03 for every period, then P04 → P09. Run P10 once for the whole country.

**Galápagos.** Set `galapagos: true` in P02 and P03: the Galápagos reference layers are used, and the terrain bands `slppost` and `shade_mask2`, not computed for the islands, are left out of the classification.

**Drawn polygons.** Draw or import them in the Code Editor as FeatureCollections and pass their names in `PARAMS`:

| Script | Parameter | Properties |
|---|---|---|
| P02 | `remapAreas` | `original`, `new` (24, 27 or 0) |
| P02, P03 | `classificationArea.inclusion` / `exclusion` | `value` = 1 |
| P03 | `additionalSamples.polygons` | – (class and number of points in `classes` and `points`) |
| P03 | `additionalSamplesYears` | `reference` (class), `t0`, `t1` (years) |

## 🧰 Requirements

- A [Google Earth Engine](https://earthengine.google.com/) account.
- Code Editor modules (loaded with `require`, must be public):
  - `users/mapbiomasecuador/LULC:COLECCION4/05-modules/CollectionDirectories.js` – asset paths.
  - `users/mapbiomasecuador/LULC:MODULES/Palettes.js` – Collection 4 color palette.
- Input assets: annual mosaics (LULC step 1), infrastructure regions, reference layers, stable pixels of the previous collection, terrain (ALOS DEM, `slppost2_30_v3`, `shademask2_v3`), JRC Global Surface Water, MapBiomas Ecuador Collection 3 map (charts), country boundary (P10).
- Optional: Planet NICFI basemaps (P01, P02) require access to the NICFI program.

## 👥 Authors

- MapBiomas Ecuador team (EcoCiencia)
- MapBiomas Network team

### Contact and more information

This initiative is part of the MapBiomas Network, coordinated by MapBiomas Ecuador. More information at [ecuador.mapbiomas.org](https://ecuador.mapbiomas.org/).
