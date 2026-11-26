<p align="center">
  <img src="https://github.com/user-attachments/assets/da7fdaf6-597c-481a-a477-dcc8f228b86f" width="220" style="margin-right: 20px;"/>
  <img src="https://github.com/user-attachments/assets/52c8495f-1446-4b26-9025-f2393127f6e5" width="220"/>
</p>

# 🏙️ MapBiomas Ecuador – Urban Infrastructure

Google Earth Engine scripts used by **MapBiomas Ecuador** ([EcoCiencia](https://www.ecociencia.org/)) to map **urban infrastructure** in Ecuador, year by year, from Landsat imagery. Urban infrastructure is one of the **cross-cutting themes** of MapBiomas Ecuador and is mapped in Collections 3 and 4.

## 🌱 What is a cross-cutting theme?

Some land-cover classes are hard to separate in the general land-cover map. For them, MapBiomas develops **cross-cutting themes**: specific methods that map **a single class of interest** independently from the general map. During the **integration** of each collection, the result of each cross-cutting theme is incorporated into the final land-cover map using priority rules.

## 🏘️ Urban infrastructure in Ecuador

Urban infrastructure is mapped as **built-up areas**: cities, towns and other areas covered by buildings, roads and other artificial surfaces. It is classified with its own regions (different from the regions of the general map), and the samples and classification are made by periods.

| Class | Value |
|---|---|
| Urban infrastructure | `24` |
| Non-urban | `27` |

**Reference layers** used to build the area of interest and the samples:

| Source | Description |
|---|---|
| MapBiomas Ecuador | Stable and accumulated urban pixels of the previous collection |
| ESRI, ESA WorldCover | Global built-up area maps |
| World Settlement Footprint | Settlement extent (2015, 2019, evolution 1985–2015) |
| CIESIN / Facebook | High-resolution population density |
| Global land cover and land use | Built-up class (2019, 2020) |
| MAATE | National land-cover maps (1990, 2000, 2008, 2014–2022) |
| Building presence | Building presence 2016–2023 |

*ESA: European Space Agency. MAATE: Ministry of Environment, Water and Ecological Transition of Ecuador.*

More details in the Algorithm Theoretical Basis Document (ATBD): [ecuador.mapbiomas.org/atbd](https://ecuador.mapbiomas.org/atbd/).

## 🗂️ Collections

| Collection | Folder | Period | Status |
|---|---|---|---|
| Collection 3 | [`collection_3/`](collection_3/) | 1985–2024 | Published |
| Collection 4 | [`collection_4/`](collection_4/) | 1985–2025 | Published – see its [README](collection_4/README.md) |

## 🔁 Method

For each classification region, an **area of interest (ROI)** is built from the reference layers. Inside it, urban and non-urban samples are taken from stable pixels of the previous collection, and **Random Forest** classifies each year. The time series is then corrected with post-classification filters, and all regions are integrated into the national map.

```mermaid
flowchart LR
    A["Reference ROI"] --> B["Training<br/>samples"]
    B --> C["Random Forest<br/>per year"]
    C --> D["Stack<br/>one band per year"]
    D --> E["Gap fill<br/>· Temporal<br/>· Frequency<br/>· Spatial"]
    E --> F(["Urban<br/>infrastructure map"])
```

| Step | Collection 3 | Collection 4 | What it does |
|---|---|---|---|
| Reference ROI | `P01-urban-reference.js` | `P01-reference-roi.js` | Area of interest from the reference layers, with a buffer |
| Samples | `P02-sample-points.js` | `P02-training-samples.js` | Urban and non-urban points from stable pixels |
| Classification | `P03-classification-urban.js` | `P03-classification.js` | Random Forest per year inside the ROI |
| Stack | `P04-stack-to-multiband.js` | `P04-stack-multiband.js` | One image with a band per year |
| Gap fill | `P05-gapfill-filter.js` | `P05-gapfill-filter.js` | Fills years with no mosaic data with the neighboring years |
| Temporal filter | `P06-temporal-filter.js` | `P06-temporal-filter.js` | Corrects interruptions of 1 to 3 years and the first and last years |
| Frequency filter (urban) | `P07-frecuency-last-year-urban-filter.js` | `P07-frequency-filter.js` | Frequent urban pixels stay urban from their first urban year onward |
| Frequency filter (non-urban) | `P08-frequency-first-year-not-urban-filter.js` | `P08-frequency-filter-non-urban.js` | Frequent non-urban pixels keep only the final urban years |
| Spatial filter | `P09-spatial-filter.js` | `P09-spatial-filter.js` | Small patches (5 pixels or fewer and a 3 × 3 window in Collection 3, fewer than 5 and an 11 × 11 window in Collection 4) take the most frequent class around them |
| Integration | – | `P10-integration.js` | National urban infrastructure map |

## 📂 Repository structure

```
ecuador-urban/
├── readme.md                     # This page
├── collection_3/                 # Collection 3
│   ├── P01-urban-reference.js
│   ├── ...
│   └── P09-spatial-filter.js
└── collection_4/                 # Collection 4
    ├── README.md                 # Detailed description of each step and versions
    ├── P01-reference-roi.js
    ├── ...
    └── P10-integration.js
```

## 🚀 How to use

1. Get a [Google Earth Engine](https://earthengine.google.com/) account and open the [Code Editor](https://code.earthengine.google.com/).
2. Choose the collection and open its scripts in order, or paste them into new scripts.
3. Edit the parameters at the top of each script and click **Run**.
4. For Collection 4, follow its [README](collection_4/README.md): it explains each step, the inputs and outputs, and the version numbers that connect the scripts.

## 🔗 Related

- MapBiomas Ecuador land-cover and land-use scripts (general map): `ecuador-lulc` repository.
- MapBiomas Ecuador platform: [ecuador.mapbiomas.org](https://ecuador.mapbiomas.org/).

## 👥 Authors

MapBiomas Ecuador Urban Areas Mapping Group (EcoCiencia), with the MapBiomas Amazonía / RAISG development team.

### Contact and more information

This initiative is part of the MapBiomas Network, coordinated by MapBiomas Ecuador. More information at [ecuador.mapbiomas.org](https://ecuador.mapbiomas.org/).
