# SCADA Flash Dashboard — CBG Plant Operations Analytics

A self-contained, offline HTML dashboard that converts a SCADA / historian Excel export into a complete **CBG plant operations review in seconds**.

No server. No database. No BI licence. No internet connection required.

Upload an `.xlsx` workbook and the dashboard automatically validates, calculates, visualizes, and verifies plant-performance metrics across production, digestion, gas quality, utilities, methane balance, reliability, alerts, and data quality.

---

## Overview

SCADA and historian exports often contain everything required for an operations review, but turning that raw data into useful management information normally requires several manual steps:

```text
SCADA Export
     ↓
Excel Cleaning
     ↓
Calculations
     ↓
Charts / KPIs
     ↓
PowerPoint / BI Dashboard
     ↓
Management Review
```

**SCADA Flash Dashboard removes those steps:**

```text
SCADA Excel Export
        ↓
   Drop into Dashboard
        ↓
Validation + Calculation + Verification
        ↓
Complete Operations Review
```

The entire application runs locally in the browser.

---

## Key Features

### Executive Overview

* Production KPIs
* Waste intake and processing
* RBG production
* CBG production and sales
* CBG yield
* Methane slippage
* Material and gas flow visualization
* Production-performance trends
* Configurable operational status indicators

### Waste Processing

* Waste intake
* Waste processed
* Reject quantity
* Reject rate
* Slurry production
* Waste-to-RBG yield
* Production trends

### Digester Performance

Six configurable operating-band gauges:

* HRT
* Pressure
* Balloon level
* Temperature
* pH
* Slurry level

Also includes:

* RBG quality
* Parameter statistics
* Min / max / average values
* Operating-limit compliance
* Daily trends

### RBG Performance

* RBG production
* Flare volume
* Gas composition
* Methane concentration
* CO₂
* H₂S
* Gas-quality trends
* H₂S monitoring on its own configured scale

### CBG Performance

* CBG production
* CBG sales
* CBG flare
* CH₄ quality
* GCV
* Density
* Quality compliance

The quality-compliance view evaluates **every configured parameter for every valid day** against its applicable specification.

### Methane Balance

A complete mass-balance view from raw biogas to gas sold.

The dashboard distinguishes between:

* **Workbook values** — directly available in the source workbook
* **Derived values** — calculated by the dashboard

Derived calculations are explicitly labelled rather than presented as if they were source measurements.

### Utilities

Track:

* Electricity consumption
* Water consumption
* Absolute consumption
* Consumption per unit of production
* Utility intensity trends

### Decanter Performance

* Decanter output
* Running hours
* Productivity
* Rolling-average productivity
* Production vs operating-time analysis

### Equipment Reliability

Reliability analysis includes:

* MTTR
* MTBF
* Availability
* Downtime
* Equipment Pareto
* Area Pareto
* Failure-type Pareto
* Root-cause Pareto

### Alerts & Exceptions

Every configured threshold breach in the selected period is surfaced and ranked.

This makes the dashboard useful not only for reporting what happened, but also for identifying where management attention is required.

### Data Quality

The dashboard validates the uploaded workbook and reports:

* Missing sheets
* Missing columns
* Invalid dates
* Duplicate records
* Negative volumes
* Dirty / malformed rows
* Calculation discrepancies
* Configured limits
* Workbook data dictionary
* Source-vs-calculated verification results

Invalid records are reported and excluded from calculations rather than silently contaminating the analysis.

---

## Data Verification

Verification is a core feature of the dashboard.

The sample workbook contains pre-calculated metrics such as:

* Yields
* Ratios
* Intensities
* Performance indicators

The dashboard independently recalculates these values from the underlying raw columns and compares the results with the workbook's stored calculations.

```text
Raw Workbook Data
       ↓
Dashboard Calculation
       ↓
Compare with Workbook Calculation
       ↓
MATCH / DISCREPANCY
```

The dashboard **does not silently overwrite source calculations**.

This provides an additional check that the workbook and dashboard are producing consistent results.

---

## Configuration-Driven Architecture

The dashboard is designed so that plant-specific logic does not need to be scattered throughout the application.

The main schema and metric definitions are maintained in:

```text
src/config.js
```

This includes:

* Sheet names
* Column names
* Units
* Metric definitions
* KPI definitions
* Section definitions
* Formatting rules
* Threshold mappings
* Target mappings
* Percentage formats

### Configurable Limits

Operational targets and limits are read from the:

```text
Targets_Limits
```

sheet.

The dashboard therefore does not hardcode operating limits into the UI.

Changing the limits in the workbook changes how the dashboard evaluates the data.

---

## Important Design Principles

### 1. No Hardcoded Operational Numbers

Values displayed on the dashboard are calculated from the uploaded workbook.

Targets and limits are sourced from `Targets_Limits`.

If a required sheet or dataset is unavailable, the corresponding section is disabled with an explanation instead of displaying fabricated or incomplete results.

### 2. Status Is Not the Same as Variance

The dashboard intentionally separates:

**Variance from target**

from

**Operational status**

For example, a metric can be significantly above its target while still being inside the configured warning/operating band.

These are different analytical questions and should not be combined into a single status number.

### 3. Derived Values Are Explicit

Calculated values are labelled as:

* `Workbook`
* `Derived`

This is particularly important in the methane balance, where some legs are calculated using relationships such as:

```text
Volume × CH₄% × Density
```

### 4. Fail Loudly, Degrade Gracefully

Bad data is not silently ignored.

The dashboard identifies and reports:

* Invalid dates
* Missing fields
* Negative values
* Duplicate records
* Missing sheets
* Missing columns
* Calculation discrepancies

Sections that cannot be reliably calculated are disabled rather than populated with assumptions.

---

## Quick Start

### 1. Open the Dashboard

Open:

```text
dist/CBG_Plant_Analytics.html
```

in a modern browser.

The application runs completely offline.

### 2. Start with Demo Data

The dashboard opens with a bundled demo dataset so the interface can be reviewed immediately.

The demo dataset is clearly identified in the application.

### 3. Upload Your SCADA Workbook

Click:

```text
Upload Workbook
```

and select your `.xlsx` SCADA / historian export.

The dashboard will automatically:

1. Parse the workbook
2. Validate the schema
3. Validate data quality
4. Apply configured limits
5. Recalculate derived metrics
6. Verify pre-calculated workbook metrics
7. Rebuild KPIs
8. Rebuild charts
9. Recalculate alerts
10. Update all operational sections

### 4. Filter the Analysis

Use the dashboard filters to select:

* Date range
* Plant / site

All relevant KPIs, charts, tables, and alerts update based on the selected data.

### 5. Export

Filtered results can be exported for further analysis or reporting.

Supported outputs include:

* CSV
* XLSX
* Print / PDF

---

## Repository Structure

```text
.
├── dist/
│   └── CBG_Plant_Analytics.html
│
├── src/
│   ├── index.html
│   ├── config.js
│   ├── core.js
│   ├── app.js
│   ├── styles.css
│   ├── demo-data.js
│   │
│   └── vendor/
│       ├── chart.js
│       └── sheetjs
│
├── data/
│   └── SCADA_Data_sample.xlsx
│
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATA_SCHEMA.md
│   └── VERIFICATION.md
│
├── scripts/
│   └── build_single_file.py
│
├── LICENSE
└── README.md
```

---

## Sample Dataset

A sample workbook is included for testing:

```text
data/SCADA_Data_sample.xlsx
```

It contains:

* 1,924 rows
* 9 sheets
* 12 months of daily plant data

The workbook demonstrates the expected structure and allows the dashboard to be tested without connecting to a live historian.

---

## Expected Workbook Structure

The dashboard expects a structured Excel workbook containing the required operational datasets.

Typical datasets include:

```text
Production
Waste
Digester
RBG
CBG
Utilities
Decanter
Breakdown / Reliability
Targets_Limits
Data Dictionary
```

The exact schema is documented in:

```text
docs/DATA_SCHEMA.md
```

A blank workbook template can also be generated from within the dashboard.

---

## Handling Percentage Data

Industrial workbooks commonly store percentages in different formats.

For example:

```text
0.96
```

may represent:

```text
96%
```

while another workbook may directly store:

```text
96
```

The dashboard handles these formats through column-level configuration rather than applying a single global assumption.

This ensures that:

* Source values
* Calculated metrics
* Targets
* Limits
* Visualizations

are compared using consistent units.

---

## Trend Granularity

Trend resolution automatically adapts to the selected date range.

Typical behavior:

```text
Short range  → Daily
Medium range → Weekly
Long range   → Monthly
```

This prevents long-range charts from becoming unreadable while preserving detailed resolution for short operational investigations.

---

## Technology

The dashboard intentionally uses a lightweight browser-native stack.

| Technology         | Purpose                       |
| ------------------ | ----------------------------- |
| HTML               | Application structure         |
| CSS                | UI and responsive layout      |
| Vanilla JavaScript | Application logic             |
| Chart.js 4.x       | Charts and visualizations     |
| SheetJS            | Excel workbook parsing/export |
| Python             | Single-file build script      |

There is:

* No React
* No Vue
* No Angular
* No backend
* No database
* No API server
* No cloud dependency
* No network calls at runtime

---

## Single-File Build

The repository contains readable source files for development and a compiled standalone HTML distribution.

To rebuild the dashboard:

```bash
python scripts/build_single_file.py
```

The generated file is:

```text
dist/CBG_Plant_Analytics.html
```

The build process does not require a JavaScript package manager or frontend build system.

---

## Offline Operation

The production dashboard is designed to operate without internet connectivity.

All required application assets are bundled into the standalone HTML distribution.

This makes it suitable for:

* Plant control rooms
* Operations meetings
* Management review rooms
* Restricted industrial networks
* Air-gapped environments
* Offline demonstrations

No uploaded workbook data is sent to an external server by the dashboard.

---

## Adapting to Another Plant

The engine is designed to be reusable across plants.

For a different plant or historian export, update:

```text
src/config.js
```

to map:

* Sheet names
* Column headers
* Units
* Metrics
* Limits
* Targets
* KPI definitions
* Section mappings

Then rebuild:

```bash
python scripts/build_single_file.py
```

The underlying calculation and rendering engine can remain unchanged.

---

## Validation Coverage

The dashboard has been tested against several problematic workbook scenarios, including:

* Missing sheets
* Missing columns
* Malformed data
* Dirty rows
* Invalid dates
* `DD/MM/YYYY` date strings
* Duplicate records
* Negative volumes
* Minimal single-sheet workbooks
* Calculation mismatches

Additional verification details are available in:

```text
docs/VERIFICATION.md
```

---

## Documentation

Additional technical documentation:

* [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — application architecture and design decisions
* [`docs/DATA_SCHEMA.md`](docs/DATA_SCHEMA.md) — expected workbook schema
* [`docs/VERIFICATION.md`](docs/VERIFICATION.md) — calculation and verification methodology

---

## Intended Use

SCADA Flash Dashboard is intended primarily for **operational analysis and management review**.

It can be used to answer questions such as:

* How much waste was processed?
* How much RBG and CBG was produced?
* Is production meeting target?
* Is methane being lost or flared?
* Are digesters operating within configured limits?
* Is CBG meeting quality specifications?
* Which utilities are consuming the most?
* Which equipment is causing downtime?
* What are the largest operational exceptions?
* Are the workbook's calculated metrics internally consistent?

It is designed to turn a raw operational export into a structured review without requiring a separate BI platform.

---

## Limitations

This dashboard is intentionally a **local analytical application**, not a replacement for a historian, SCADA system, MES, CMMS, or enterprise BI platform.

It does not provide:

* Live SCADA connectivity
* Real-time streaming
* User authentication
* Multi-user collaboration
* Centralized data storage
* Automated historian ingestion
* Enterprise scheduling
* Cloud synchronization

The input workbook must conform to the configured schema.

For production deployment across multiple plants, the configuration and validation rules should be formally reviewed against each plant's instrumentation, operating philosophy, units, and data definitions.

---

## Project Context

This project is part of a broader plant-operations analytics architecture covering three layers:

```text
SCADA / Historian
       ↓
Operations Data Backend
       ↓
Analytics / Management Information
       ↓
BI / Management Dashboard
```

Related components include:

* Plant management Excel data backend
* Power BI operations dashboard blueprint
* SCADA-to-MIS automation concepts

The objective is to demonstrate how operational data can move from raw plant instrumentation to management-ready analytics with minimal manual intervention.

---

## Licence

MIT License.

See [`LICENSE`](LICENSE).

---

## Author

Built as a portfolio project focused on **industrial operations analytics, SCADA data processing, plant MIS, reliability analysis, and management reporting**.
