<p align="center">
  <img src="https://github.com/user-attachments/assets/da7fdaf6-597c-481a-a477-dcc8f228b86f" width="220" style="margin-right: 20px;"/>
  <img src="https://github.com/user-attachments/assets/52c8495f-1446-4b26-9025-f2393127f6e5" width="220"/>
</p>

# 🏙️ Urban Infrastructure – Cross-cutting Theme (Collection 3)

Scripts used by **MapBiomas Ecuador – Collection 3** to map **urban infrastructure** (class `24`) year by year from 1985 to 2024, with Landsat mosaics and Google Earth Engine. The result has two classes: urban (`24`) and non-urban (`27`).


## 🌎 Overview

Urban infrastructure is classified one **classification region** at a time (field `id_regionC`; these regions are different from those of the general map), only inside an **area of interest (ROI)** built from reference layers. In the Pacific regions, samples and classification are made by **periods**:

| Period | Years |
|---|---|
| `p1` | 1985–1990 |
| `p2` | 1991–2000 |
| `p3` | 2001–2008 |
| `p4` | 2009–2024 |

The annual classifications are stacked into one image per region and corrected with gap fill, temporal, frequency and spatial filters.

```mermaid
flowchart LR
    P01["P01<br/>Reference<br/>ROI"] --> P02["P02<br/>Sample<br/>points"]
    P01 --> P03["P03<br/>Random Forest<br/>per year"]
    P02 --> P03
    P03 --> P04["P04<br/>Stack<br/>periods"]
    subgraph F["Filters"]
        P05["P05<br/>Gap fill"] --> P06["P06<br/>Temporal"] --> P07["P07<br/>Frequency<br/>urban"] --> P08["P08<br/>Frequency<br/>non-urban"] --> P09["P09<br/>Spatial"]
    end
    P04 --> P05
    P09 --> M(["Urban infrastructure<br/>1985–2024<br/>per region"])
```

| Class | Value |
|---|---|
| Urban infrastructure | `24` |
| Non-urban | `27` |

## 🔍 How each step works

| Script | What it does |
|---|---|
| **P01 – Urban reference** | Adds the selected reference layers (previous collection, ESRI, ESA WorldCover, World Settlement Footprint, CIESIN / Facebook, global land cover, MAATE maps): a pixel is in the ROI if at least one layer marks it as urban. Groups smaller than 10 pixels are removed and a buffer is added: 60 m, or with the proportional buffer, `BUFFER` around groups of at least 500 pixels and `lowerBuffer` around smaller groups (both 60 m by default). |
| **P02 – Sample points** | Inside the ROI: urban (24) where at least `frequency_ref` (4) reference layers mark urban; non-urban (27) where no layer marks urban. Polygons can change the reference, and the ROI can be edited with inclusion / exclusion polygons. Draws stratified random points (500 non-urban, 1000 urban) and samples the mosaics of the years to classify. |
| **P03 – Classification** | Random Forest (120 trees) per year, with Landsat 4, 5, 7 and 8 (Landsat 9 is not used). Urban is kept only where its probability is at least 0.75, a threshold the analyst adjusts by comparing the probability map with the mosaic. Water (JRC occurrence ≥ 30 %) becomes 27. Samples of other regions and polygons can be added. |
| **P04 – Stack to multiband** | Joins the classifications of the periods (`versionList`, e.g. `11`, `21`, `31`, `41` for p1–p4) into one image per region with a band per year. |
| **P05 – Gap fill** | Years with **no mosaic data** become gaps. Gaps take the class of the previous year (forward pass) and, at the start of the series, of the next year (backward pass). Also exports a metadata image with the year used for each pixel. |
| **P06 – Temporal filter** | Removes short interruptions of class 24 (1 to 3 years) and fixes the first year (class 27) and the last year (class 24). |
| **P07 – Frequency filter (urban)** | Pixels urban in more than 50 % of the years become 24 from their first urban year onward. |
| **P08 – Frequency filter (non-urban)** | Pixels non-urban in more than 50 % of the years become 27, except the final run of years with the class of the last year: only urban that lasts until the end is kept. |
| **P09 – Spatial filter** | Year by year, patches of 5 pixels or fewer (8 directions) take the most frequent class of a 3 × 3 window. |

**P05 in detail** (`-` = no mosaic data):

```
input:   -  24  24   -   -  27  27
output: 24  24  24  24  24  27  27
```

**P06 in detail:**

```
24 27 24          ->  24 24 24           middle3
24 27 27 24       ->  24 24 24 24        middle4 + middle3
24 27 27 27 24    ->  24 24 24 24 24     middle5 + middle4 + middle3
```

**P07 and P08 in detail:**

```
P07 (urban > 50 %):      27 27 24 27 24 24 27 24 24 24  ->  27 27 24 24 24 24 24 24 24 24
P08 (non-urban > 50 %):  27 24 27 27 27 24 27 27 24 24  ->  27 27 27 27 27 27 27 27 24 24
```

## 📂 Scripts

All assets are under `projects/mapbiomas-ecuador/assets/MAPBIOMAS-LULC/COLLECTION3/CROSS_CUTTING_THEMES/INFRAESTRUCTURE/`; the folders come from the module `users/mapbiomasecuador/LULC:COLECCION3/05-modules/CollectionDirectories.js`.

| Script | Input | Output |
|---|---|---|
| [`P01-urban-reference.js`](P01-urban-reference.js) | Reference layers | `STEP1_REGIONS/URBAN-REF-ACCUM-ECUADOR-<region>[-<period>]-<v>` |
| [`P02-sample-points.js`](P02-sample-points.js) | ROI, reference layers, mosaics | `pathSamplesInfraAct` · `urban-<region>-ECUADOR[-<period>]-<v>` |
| [`P03-classification-urban.js`](P03-classification-urban.js) | Samples (P02), ROI, mosaics | `pathClassificationInfraPreAct` · `URBAN-<region>-ECUADOR[-<period>]-<samples v>-<v>` (one image per period) |
| [`P04-stack-to-multiband.js`](P04-stack-to-multiband.js) | Period images of P03 | `pathClassificationInfraPreAct` · `ECUADOR-<region>-<v>` |
| [`P05-gapfill-filter.js`](P05-gapfill-filter.js) | Output of P04, mosaics | `pathClassificationInfraActFilter` · `ECUADOR-<region>-<v>` (and `-metadata`) |
| [`P06-temporal-filter.js`](P06-temporal-filter.js) | Output of P05 | same folder |
| [`P07-frecuency-last-year-urban-filter.js`](P07-frecuency-last-year-urban-filter.js) | Output of P06 | same folder |
| [`P08-frequency-first-year-not-urban-filter.js`](P08-frequency-first-year-not-urban-filter.js) | Output of P07 | same folder |
| [`P09-spatial-filter.js`](P09-spatial-filter.js) | Output of P08 | same folder |

### Versions

The default versions in the scripts are not chained: set the input version of each script to the output version of the previous one. P05 to P09 write to the **same folder**, so each one needs a different version number. In P02 and P03, the version usually starts with the period number (e.g. `urban-40605-ECUADOR-p1-11`, `urban-40605-ECUADOR-p2-21`).

## 🚀 How to use

1. Sign in to the [GEE Code Editor](https://code.earthengine.google.com/).
2. Open the script or paste it into a new script.
3. Set the region, the period (Pacific regions) and the versions in `param`.
4. Click **Run**, review the layers over the mosaics and start the export from the **Tasks** tab.
5. For each region: run P01, then P02 and P03 for every period, then P04 → P09.

P02 and P03 use geometries drawn in the Code Editor (`inclusion`, `exclusion`, `to_urban`, `to_no_urban`): create them (they can be empty) before running.

## 🧰 Requirements

- A [Google Earth Engine](https://earthengine.google.com/) account.
- Code Editor modules: `CollectionDirectories.js` (Collection 3) and the MapBiomas palettes.
- Input assets: annual mosaics, infrastructure regions, reference layers, JRC Global Surface Water.
- Optional: Planet NICFI basemaps (P01, P02) require access to the NICFI program.

## 👥 Authors

- MapBiomas Ecuador team (EcoCiencia)
- MapBiomas Network team

### Contact and more information

This initiative is part of the MapBiomas Network, coordinated by MapBiomas Ecuador. More information at [ecuador.mapbiomas.org](https://ecuador.mapbiomas.org/).
